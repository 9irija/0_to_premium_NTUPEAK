import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { flagEvidencePack, PACK_SECTIONS, type PackContent } from "@/lib/ai/judges/evidence";
import {
  evaluateExplainAnswer,
  generateExplainQuestions,
  type ExplainMaterialItem,
  type ExplainQuestion,
} from "@/lib/ai/judges/explain";
import { getScenarioRow } from "./scenarios";
import { audit } from "./audit";

export class EvidenceError extends Error {}

export function packContent(p: Record<string, unknown>): PackContent {
  return Object.fromEntries(PACK_SECTIONS.map((s) => [s.key, String(p[s.key] ?? "")])) as PackContent;
}

export async function savePack(userId: string, packId: string, content: Partial<PackContent>) {
  const pack = await prisma.evidencePack.findUnique({ where: { id: packId } });
  if (!pack || pack.userId !== userId) throw new EvidenceError("Evidence pack not found.");
  if (pack.status === "SUBMITTED" || pack.status === "APPROVED")
    throw new EvidenceError("This pack is already submitted.");
  const data: Partial<PackContent> = {};
  for (const s of PACK_SECTIONS)
    if (typeof content[s.key] === "string") data[s.key] = content[s.key]!.slice(0, 20_000);
  return prisma.evidencePack.update({ where: { id: packId }, data });
}

/** Ask the AI assistant to flag missing or thin sections (does not submit). */
export async function checkPack(userId: string, packId: string) {
  const pack = await prisma.evidencePack.findUnique({ where: { id: packId } });
  if (!pack || pack.userId !== userId) throw new EvidenceError("Evidence pack not found.");
  const flags = await flagEvidencePack(packContent(pack), userId);
  await prisma.evidencePack.update({
    where: { id: packId },
    data: { aiFlags: flags as unknown as Prisma.InputJsonValue },
  });
  return flags;
}

/** Material for an explain-it check: lines the fresher flagged in AI output, plus their own decisions. */
async function explainMaterial(pack: {
  sessionId: string | null;
  aiGenerated: string;
  changes: string;
  verification: string;
  aiLog: unknown;
}): Promise<ExplainMaterialItem[]> {
  const aiText =
    ((pack.aiLog as { output?: string }[]) ?? []).map((l) => l.output ?? "").join("\n") || pack.aiGenerated;
  const items: ExplainMaterialItem[] = [];
  if (pack.sessionId) {
    const session = await prisma.simSession.findUnique({
      where: { id: pack.sessionId },
      include: { artifactComments: true },
    });
    const row = session ? await getScenarioRow(session.scenarioId) : null;
    for (const c of session?.artifactComments.slice(0, 2) ?? []) {
      const art = row?.scenario.aiArtifacts.find((a) => a.id === c.artifactId);
      const line = art?.content.split("\n")[c.line - 1]?.trim();
      if (line)
        items.push({
          focus: `${art!.title}, line ${c.line} (you commented: "${c.comment.slice(0, 80)}")`,
          reference: line,
          aiText: art!.content,
        });
    }
  }
  if (pack.changes.trim())
    items.push({
      focus: "A change you made to the AI output",
      reference: pack.changes.split(/\n|(?<=\.)\s/)[0]!.slice(0, 200),
      aiText,
    });
  if (items.length < 3 && pack.verification.trim())
    items.push({
      focus: "How you verified the AI output",
      reference: pack.verification.split(/\n|(?<=\.)\s/)[0]!.slice(0, 200),
      aiText,
    });
  return items.slice(0, 3);
}

/** Submit a pack: run AI flags, queue mentor review, and start an explain-it check when AI was used. */
export async function submitPack(userId: string, packId: string) {
  const pack = await prisma.evidencePack.findUnique({ where: { id: packId } });
  if (!pack || pack.userId !== userId) throw new EvidenceError("Evidence pack not found.");
  if (pack.status === "SUBMITTED" || pack.status === "APPROVED")
    throw new EvidenceError("Already submitted.");
  const content = packContent(pack);
  const flags = await flagEvidencePack(content, userId);
  const missing = flags.filter((f) => f.issue.startsWith("Missing"));
  if (missing.length > 0)
    throw new EvidenceError(
      `Fill in every section before submitting (missing: ${missing.map((m) => m.section).join(", ")}).`,
    );

  const usedAi = Boolean(content.aiGenerated.trim()) || ((pack.aiLog as unknown[]) ?? []).length > 0;
  let explainId: string | null = null;
  if (usedAi) {
    const material = await explainMaterial(pack);
    if (material.length > 0) {
      const questions = await generateExplainQuestions(material, userId);
      const check = await prisma.explainCheck.create({
        data: {
          userId,
          evidencePackId: packId,
          sessionId: pack.sessionId,
          questions: questions as unknown as Prisma.InputJsonValue,
        },
      });
      explainId = check.id;
    }
  }
  await prisma.$transaction(async (tx) => {
    await tx.evidencePack.update({
      where: { id: packId },
      data: {
        status: "SUBMITTED",
        submittedAt: new Date(),
        aiFlags: flags as unknown as Prisma.InputJsonValue,
      },
    });
    await tx.reviewItem.create({
      data: {
        type: "EVIDENCE_PACK",
        fresherId: userId,
        refId: packId,
        summary: `Evidence pack submitted: ${pack.title}${flags.length ? ` (${flags.length} AI flag${flags.length > 1 ? "s" : ""})` : ""}`,
      },
    });
    await audit(tx, {
      actorId: userId,
      action: "evidence.submitted",
      entityType: "EvidencePack",
      entityId: packId,
    });
  });
  return { explainId, flags };
}

export async function reviewPack(
  mentorId: string,
  packId: string,
  decision: "APPROVED" | "CHANGES_REQUESTED",
  comment: string,
) {
  if (decision === "CHANGES_REQUESTED" && comment.trim().length < 5)
    throw new EvidenceError("Explain what needs to change.");
  await prisma.$transaction(async (tx) => {
    const pack = await tx.evidencePack.update({
      where: { id: packId },
      data: { status: decision, mentorComment: comment.trim() || null, reviewedAt: new Date() },
    });
    await tx.reviewItem.updateMany({
      where: { refId: packId, type: "EVIDENCE_PACK", status: "OPEN" },
      data: { status: "RESOLVED", resolvedById: mentorId, resolution: decision, resolvedAt: new Date() },
    });
    await audit(tx, {
      actorId: mentorId,
      action: `evidence.${decision.toLowerCase()}`,
      entityType: "EvidencePack",
      entityId: packId,
      comment,
      after: { status: decision, fresherId: pack.userId },
    });
  });
}

/** Answer one explain-it question; when all are answered, mark the check passed or flag it for the mentor. */
export async function answerExplain(userId: string, checkId: string, questionId: string, answer: string) {
  const check = await prisma.explainCheck.findUnique({ where: { id: checkId } });
  if (!check || check.userId !== userId) throw new EvidenceError("Check not found.");
  if (check.status !== "PENDING") throw new EvidenceError("This check is complete.");
  const questions = check.questions as unknown as ExplainQuestion[];
  const q = questions.find((x) => x.id === questionId);
  if (!q) throw new EvidenceError("Unknown question.");
  if (q.answer) throw new EvidenceError("Already answered.");
  const verdict = await evaluateExplainAnswer(q, answer, userId);
  const updated = questions.map((x) =>
    x.id === questionId
      ? { ...x, answer: answer.trim(), verdict: verdict.verdict, reason: verdict.reason }
      : x,
  );
  const done = updated.every((x) => x.answer);
  const flagged = updated.filter((x) => x.verdict && x.verdict !== "understood");
  const status = !done ? "PENDING" : flagged.length ? "FLAGGED" : "PASSED";
  await prisma.$transaction(async (tx) => {
    await tx.explainCheck.update({
      where: { id: checkId },
      data: {
        questions: updated as unknown as Prisma.InputJsonValue,
        status,
        completedAt: done ? new Date() : null,
      },
    });
    if (status === "FLAGGED") {
      await tx.reviewItem.create({
        data: {
          type: "EXPLAIN_FLAG",
          fresherId: userId,
          refId: checkId,
          summary: `Explain-it check flagged: ${flagged.map((f) => f.verdict).join(", ")}`,
        },
      });
    }
  });
  return { verdict, status };
}

/** Mentor resolves a flagged explain-it check (e.g. after a face-to-face conversation). */
export async function resolveExplainFlag(mentorId: string, checkId: string, pass: boolean, comment: string) {
  if (comment.trim().length < 5) throw new EvidenceError("A comment is required.");
  await prisma.$transaction(async (tx) => {
    await tx.explainCheck.update({ where: { id: checkId }, data: { status: pass ? "PASSED" : "FLAGGED" } });
    await tx.reviewItem.updateMany({
      where: { refId: checkId, type: "EXPLAIN_FLAG", status: "OPEN" },
      data: {
        status: "RESOLVED",
        resolvedById: mentorId,
        resolution: pass ? "Passed after review" : "Remains flagged",
        resolvedAt: new Date(),
      },
    });
    await audit(tx, {
      actorId: mentorId,
      action: pass ? "explain.passed_by_mentor" : "explain.kept_flagged",
      entityType: "ExplainCheck",
      entityId: checkId,
      comment,
    });
  });
}
