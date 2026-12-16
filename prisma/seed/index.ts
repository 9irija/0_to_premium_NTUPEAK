/**
 * Demo seed: wipes the database and creates
 *  - Stage A course material (with pgvector embeddings) and the 6 scenarios
 *  - demo accounts Linh (fresher), Minh (mentor), Admin (PM) plus a second mentor
 *  - "2026 Batch 2": 12 freshers at every stage, including Linh's full, real journey
 *  - "2026 Batch 1": 10 freshers who finished the programme (data for TFAD and simulator validation)
 *  - two historical time-based batches carrying the editable baseline TFAD
 *
 * Linh's simulator sessions are played through the real engine and judges in mock mode, so her
 * debriefs, evidence and scores are exactly what the app produces.
 */
import bcrypt from "bcryptjs";
import type { Prisma, Stage, TaskType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { resetLLM } from "@/lib/ai/llm";
import { setCourseEmbedding, setFeedbackEmbedding } from "@/lib/ai/retrieval";
import { businessRules, STAGES, type StageId } from "@/lib/domain/config";
import { finalise, scoreToLevel, type CompetencyResult } from "@/lib/domain/grading";
import { computeTfad } from "@/lib/domain/tfad";
import { loadScenarioFiles } from "@/lib/scenarios/load";
import * as sim from "@/lib/services/simulator";
import { DOMAIN_KEYS, getDomain, lessonId, quizId, type DomainKey } from "@/lib/training/domains";
import { SECURITY_LESSONS, SECURITY_QUIZ } from "@/lib/training/security";
import { COURSE } from "./course";
import { linhScripts, type LinhScript } from "./linh";
import { tuanNegativeScript } from "./tuan";
import { generateScript } from "./generate";
import { TIPS } from "./tips";

const day = (s: string) => new Date(`${s}T09:00:00.000Z`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const iso = (d: Date) => d.toISOString().slice(0, 10);

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261215);
const between = (min: number, max: number) => min + rand() * (max - min);
const int = (min: number, max: number) => Math.round(between(min, max));

async function wipe() {
  const tables = [
    "AuditLog",
    "QuizAttempt",
    "LessonProgress",
    "ReviewItem",
    "ScoreOverride",
    "Judgement",
    "ExplainCheck",
    "EvidencePack",
    "ArtifactComment",
    "SimMessage",
    "SimSession",
    "VivaSession",
    "StageCTask",
    "ModuleFeedback",
    "StageApproval",
    "StageHistory",
    "Scenario",
    "CourseChunk",
    "User",
    "Batch",
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} CASCADE`);
}

function vivaCompetencies(target: number): CompetencyResult[] {
  return finalise(
    businessRules.viva.topics.map((t, i) => {
      const score = Math.max(
        30,
        Math.min(99, Math.round(target + [3, -2, 1, -3, 2, -1][i]! + between(-2, 2))),
      );
      return {
        competency: t.toLowerCase().replace(/\s+/g, "_"),
        name: t,
        weight: 1,
        score,
        level: scoreToLevel(score),
        evidence: ["Seeded viva answer."],
        rationale: "Synthetic historical viva (seed data).",
      };
    }),
    businessRules.stageBPass,
  ).competencies;
}

/**
 * Training history: security induction (lessons + passed quiz) and optionally a domain track.
 * `upTo` controls how far the fresher got: "none" | "security" | "domain-partial" | "complete".
 */
async function seedTraining(
  userId: string,
  domain: DomainKey | null,
  start: Date,
  upTo: "none" | "security" | "domain-partial" | "complete" = "complete",
) {
  if (upTo === "none") return;
  await prisma.lessonProgress.createMany({
    data: SECURITY_LESSONS.map((l) => ({
      userId,
      lessonId: lessonId("security", l.key),
      completedAt: start,
    })),
  });
  await prisma.quizAttempt.create({
    data: {
      userId,
      quizId: quizId("security"),
      score: 90,
      passed: true,
      answers: Object.fromEntries(
        SECURITY_QUIZ.map((q, i) => [q.id, i === 3 ? (q.answer + 1) % 4 : q.answer]),
      ),
      createdAt: addDays(start, 1),
    },
  });
  if (!domain || upTo === "security") return;
  await prisma.user.update({ where: { id: userId }, data: { domain } });
  const track = getDomain(domain)!;
  const lessons = upTo === "domain-partial" ? track.lessons.slice(0, 2) : track.lessons;
  await prisma.lessonProgress.createMany({
    data: lessons.map((l, i) => ({
      userId,
      lessonId: lessonId(domain, l.key),
      completedAt: addDays(start, 2 + i),
    })),
  });
  if (upTo === "complete")
    await prisma.quizAttempt.create({
      data: {
        userId,
        quizId: quizId(domain),
        score: 100,
        passed: true,
        answers: Object.fromEntries(track.quiz.map((q) => [q.id, q.answer])),
        createdAt: addDays(start, 7),
      },
    });
}

async function createJudgement(data: {
  userId: string;
  module: string;
  comps: CompetencyResult[];
  at: Date;
  sessionId?: string;
  vivaId?: string;
  panel?: unknown;
  rule?: "viva";
}) {
  const f = finalise(data.comps, businessRules.stageBPass);
  return prisma.judgement.create({
    data: {
      userId: data.userId,
      module: data.module,
      sessionId: data.sessionId,
      vivaId: data.vivaId,
      judgeModel: "mock:deterministic · seed",
      competencies: f.competencies as unknown as Prisma.InputJsonValue,
      originalCompetencies: f.competencies as unknown as Prisma.InputJsonValue,
      overallScore: f.overall,
      originalOverall: f.overall,
      grade: f.grade,
      passed: f.passed,
      deterministic: { synthetic: true },
      panel: data.panel as Prisma.InputJsonValue | undefined,
      createdAt: data.at,
    },
  });
}

async function recordStages(
  userId: string,
  mentorId: string,
  timeline: { stage: StageId; enteredAt: Date; exitedAt: Date | null }[],
) {
  for (const [i, h] of timeline.entries()) {
    await prisma.stageHistory.create({
      data: { userId, stage: h.stage as Stage, enteredAt: h.enteredAt, exitedAt: h.exitedAt },
    });
    const prev = timeline[i - 1];
    if (prev) {
      await prisma.stageApproval.create({
        data: {
          userId,
          fromStage: prev.stage as Stage,
          toStage: h.stage as Stage,
          approvedById: mentorId,
          comment: "All criteria met; approved.",
          checklist: [],
          createdAt: h.enteredAt,
        },
      });
      await prisma.auditLog.create({
        data: {
          actorId: mentorId,
          action: "stage.approved",
          entityType: "User",
          entityId: userId,
          before: { stage: prev.stage },
          after: { stage: h.stage },
          comment: "All criteria met; approved.",
          createdAt: h.enteredAt,
        },
      });
    }
  }
}

async function packFor(
  userId: string,
  title: string,
  at: Date,
  link: { sessionId?: string; stageCTaskId?: string },
  status: "APPROVED" | "SUBMITTED" = "APPROVED",
  content?: Partial<Record<string, string>>,
) {
  return prisma.evidencePack.create({
    data: {
      userId,
      title,
      ...link,
      understanding:
        content?.understanding ??
        "The client needed a reliable feature for their operations team; I restated the need and confirmed it in writing before building.",
      clarifications:
        content?.clarifications ??
        "Q: Who uses this and which data do they need? A: Store and operations managers, their own data only.\nQ: What is the deadline? A: End of the sprint.",
      aiGenerated:
        content?.aiGenerated ??
        "Used the AI assistant to draft the first version of the code and a list of edge cases to test.",
      verification:
        content?.verification ??
        "Ran unit tests for the main path and edge cases (empty data, permissions, boundary dates) in the test environment, and reproduced the reported issue before fixing it.",
      changes:
        content?.changes ??
        "Replaced an invented library call with a real API, added a server-side permission check and parameterised the query.",
      risks:
        content?.risks ??
        "Performance with very large data sets is not yet measured; assumed current traffic levels.",
      status,
      submittedAt: at,
      reviewedAt: status === "APPROVED" ? addDays(at, 1) : null,
      mentorComment: status === "APPROVED" ? "Clear and well verified." : null,
      createdAt: at,
    },
  });
}

async function passedExplain(
  userId: string,
  packId: string,
  at: Date,
  answers?: { question: string; answer: string; reference: string }[],
) {
  const qs = (
    answers ?? [
      {
        question: "Explain in your own words why you added the server-side permission check.",
        answer:
          "Because the store id comes from the URL, any manager could change it and read another store's data, so the server must check ownership before returning the file.",
        reference: "Server-side permission check",
      },
    ]
  ).map((a, i) => ({
    id: `q${i + 1}`,
    focus: a.reference,
    question: a.question,
    reference: a.reference,
    aiText: "",
    answer: a.answer,
    verdict: "understood",
    reason: "Explains the reasoning in their own words.",
  }));
  return prisma.explainCheck.create({
    data: {
      userId,
      evidencePackId: packId,
      questions: qs as unknown as Prisma.InputJsonValue,
      status: "PASSED",
      createdAt: at,
      completedAt: at,
    },
  });
}

/** Play a scripted session through the real simulator engine and judges, backdated to `at`. */
async function playScript(
  userId: string,
  script: LinhScript,
  at: Date,
  scenarioIds: Record<string, string>,
): Promise<{ sessionId: string; judgementId: string; packId: string }> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await playScriptOnce(userId, script, at, scenarioIds);
    } catch (err) {
      if (attempt >= 4) throw err;
      // A dropped connection to the hosted database: abandon the half-played session and retry.
      console.warn(`[seed] retrying ${script.slug} (attempt ${attempt + 1}) after a database error`);
      await new Promise((r) => setTimeout(r, 3000 * attempt));
      await prisma.simSession
        .updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "ABANDONED" } })
        .catch(() => undefined);
    }
  }
}

async function playScriptOnce(
  userId: string,
  script: LinhScript,
  at: Date,
  scenarioIds: Record<string, string>,
) {
  const sessionId = await sim.startSession(userId, scenarioIds[script.slug]!);
  for (const q of script.assistant) await sim.askAssistant(userId, sessionId, q);
  for (const m of script.client) await sim.sendClientMessage(userId, sessionId, m);
  for (const [artifactId, line, text] of script.comments)
    await sim.addArtifactComment(userId, sessionId, artifactId, line, text);
  for (const a of script.actions) await sim.takeAction(userId, sessionId, a);
  if (script.senior) await sim.sendSeniorMessage(userId, sessionId, script.senior, true);
  await sim.submitRestatement(userId, sessionId, script.restatement);
  const judgementId = await sim.endSession(userId, sessionId);
  const msgs = await prisma.simMessage.findMany({ where: { sessionId }, orderBy: { createdAt: "asc" } });
  for (const [i, m] of msgs.entries())
    await prisma.simMessage.update({
      where: { id: m.id },
      data: { createdAt: new Date(at.getTime() + i * 60_000) },
    });
  await prisma.artifactComment.updateMany({ where: { sessionId }, data: { createdAt: at } });
  await prisma.simSession.update({
    where: { id: sessionId },
    data: { startedAt: at, endedAt: new Date(at.getTime() + 2 * 3_600_000) },
  });
  await prisma.judgement.update({
    where: { id: judgementId },
    data: { createdAt: new Date(at.getTime() + 2 * 3_600_000) },
  });
  await prisma.auditLog.updateMany({ where: { entityId: judgementId }, data: { createdAt: at } });
  const pack = await prisma.evidencePack.findFirstOrThrow({ where: { sessionId } });
  return { sessionId, judgementId, packId: pack.id };
}

async function main() {
  process.env.LLM_PROVIDER = "mock"; // deterministic, no API calls during seeding
  process.env.LLM_RATE_LIMIT_PER_MINUTE = "100000"; // the seed plays many sessions per user quickly
  resetLLM();
  console.log("[seed] wiping database…");
  await prisma.$executeRawUnsafe("CREATE EXTENSION IF NOT EXISTS vector");
  await wipe();

  // ---------- Course material ----------
  for (const c of COURSE) {
    const row = await prisma.courseChunk.create({
      data: {
        topic: c.topic,
        title: c.title,
        content: c.content,
        meta: { questions: c.questions, keyTerms: c.keyTerms, followUp: c.followUp },
      },
    });
    await setCourseEmbedding(row.id, `${c.topic} ${c.title} ${c.content}`);
  }

  // ---------- Scenarios ----------
  const scenarios = loadScenarioFiles();
  const scenarioIds: Record<string, string> = {};
  for (const s of scenarios) {
    const row = await prisma.scenario.create({
      data: {
        slug: s.slug,
        version: s.version,
        module: s.module,
        industry: s.persona.industry,
        title: s.title,
        content: s as unknown as Prisma.InputJsonValue,
      },
    });
    scenarioIds[s.slug] = row.id;
  }
  const byModule = (m: string) => scenarios.filter((s) => s.module === m);
  console.log(`[seed] ${COURSE.length} course chunks, ${scenarios.length} scenarios`);

  // ---------- Batches ----------
  const hist1 = await prisma.batch.create({
    data: {
      name: "2025 Batch 1 (time-based)",
      startDate: day("2025-03-03"),
      isHistorical: true,
      baselineTfadDays: 92,
    },
  });
  const hist2 = await prisma.batch.create({
    data: {
      name: "2025 Batch 2 (time-based)",
      startDate: day("2025-08-04"),
      isHistorical: true,
      baselineTfadDays: 86,
    },
  });
  const batch1 = await prisma.batch.create({ data: { name: "2026 Batch 1", startDate: day("2026-03-02") } });
  const batch2 = await prisma.batch.create({ data: { name: "2026 Batch 2", startDate: day("2026-08-17") } });
  void hist1;
  void hist2;

  // ---------- Accounts ----------
  const env = (k: string, d: string) => process.env[k] || d;
  const hash = (p: string) => bcrypt.hash(p, 10);
  const defaultHash = await hash(env("DEMO_DEFAULT_PASSWORD", "fresher-demo-123"));
  const admin = await prisma.user.create({
    data: {
      email: env("DEMO_ADMIN_EMAIL", "admin@zerotopremium.dev"),
      name: "Admin (PM)",
      role: "ADMIN",
      stage: "CUSTOMER_READY",
      passwordHash: await hash(env("DEMO_ADMIN_PASSWORD", "admin-demo-123")),
    },
  });
  const minh = await prisma.user.create({
    data: {
      email: env("DEMO_MENTOR_EMAIL", "minh@zerotopremium.dev"),
      name: "Minh",
      role: "MENTOR",
      stage: "CUSTOMER_READY",
      passwordHash: await hash(env("DEMO_MENTOR_PASSWORD", "minh-demo-123")),
    },
  });
  const thu = await prisma.user.create({
    data: {
      email: "thu@zerotopremium.dev",
      name: "Thu",
      role: "MENTOR",
      stage: "CUSTOMER_READY",
      passwordHash: defaultHash,
    },
  });
  void admin;

  // ---------- Linh: the full journey ----------
  const linhStart = day("2026-08-17");
  const linh = await prisma.user.create({
    data: {
      email: env("DEMO_FRESHER_EMAIL", "linh@zerotopremium.dev"),
      name: "Linh",
      role: "FRESHER",
      stage: "C3",
      stageEnteredAt: day("2026-11-16"),
      startDate: linhStart,
      batchId: batch2.id,
      mentorId: minh.id,
      passwordHash: await hash(env("DEMO_FRESHER_PASSWORD", "linh-demo-123")),
    },
  });
  await recordStages(linh.id, minh.id, [
    { stage: "A", enteredAt: linhStart, exitedAt: day("2026-09-04") },
    { stage: "B", enteredAt: day("2026-09-07"), exitedAt: day("2026-09-25") },
    { stage: "C1", enteredAt: day("2026-09-28"), exitedAt: day("2026-10-16") },
    { stage: "C2", enteredAt: day("2026-10-19"), exitedAt: day("2026-11-13") },
    { stage: "C3", enteredAt: day("2026-11-16"), exitedAt: null },
  ]);
  // Security induction on day one, then the Retail domain track (her simulator work is retail).
  await seedTraining(linh.id, "retail", linhStart);

  // Stage A viva (adaptive: one follow-up on AI literacy).
  const vivaTurns = [
    {
      topic: "Company policy",
      q: COURSE[0]!.questions[0]!,
      a: "I would never copy production data to my laptop. I would ask for an anonymised copy in the test environment, work only in approved systems with the minimum data needed, and report immediately if anything leaked.",
      s: 92,
    },
    {
      topic: "Core concepts",
      q: COURSE[3]!.questions[0]!,
      a: "I would ask which report, which format, who has permissions to see which data, and when they need it. Then I restate my understanding and confirm it in writing, because implicit requirements like security are rarely said out loud.",
      s: 95,
    },
    {
      topic: "AI literacy",
      q: COURSE[6]!.questions[0]!,
      a: "I would check whether it exists before using it.",
      s: 40,
    },
    {
      topic: "AI literacy",
      q: `Let's go one step deeper on ai output must be verified: ${COURSE[6]!.followUp}`,
      a: "An AI might write a date check with >= instead of >, so a boundary case passes when it should fail. I would verify against the documentation, run it in a test environment and add an edge case test, because I am responsible for what I submit even if an AI wrote it. Hallucinated functions are common too.",
      s: 90,
      follow: true,
    },
    {
      topic: "Soft skills",
      q: COURSE[9]!.questions[0]!,
      a: "I would list each change, ask the client to prioritise, and explain the trade-off: more scope means a later date or a separate change request. Then I confirm the agreement in writing and keep unrelated issues separate.",
      s: 93,
    },
    {
      topic: "Security awareness",
      q: COURSE[12]!.questions[0]!,
      a: "I would not click the link or reply. I would report it with the report-phishing button, because IT never asks for passwords, and I would never share my password or MFA code with anyone.",
      s: 91,
    },
    {
      topic: "Professional ownership",
      q: COURSE[14]!.questions[0]!,
      a: "I would tell my mentor early and be transparent that the change was AI-assisted, explain the impact and how I found it, and propose a fix with a test. It is my responsibility, so I will follow up until it is resolved.",
      s: 94,
    },
  ];
  const linhViva = await prisma.vivaSession.create({
    data: {
      userId: linh.id,
      status: "COMPLETED",
      startedAt: day("2026-09-03"),
      completedAt: day("2026-09-03"),
      turns: vivaTurns.map((t, i) => ({
        id: `t${i + 1}`,
        topic: t.topic,
        question: t.q,
        chunkIds: [],
        isFollowUp: Boolean(t.follow),
        answer: t.a,
        score: t.s,
        rationale:
          t.s >= 60
            ? "Covers the key ideas in their own words."
            : "Too short: does not explain how to verify.",
        evidence: [t.a.split(". ")[0] ?? t.a],
      })),
    },
  });
  const vivaComps: CompetencyResult[] = [
    {
      competency: "company_policy",
      name: "Company policy",
      weight: 1,
      score: 92,
      level: "Exemplary",
      evidence: ["I would never copy production data to my laptop"],
      rationale: "Anonymised test data, approved systems, reporting.",
    },
    {
      competency: "core_concepts",
      name: "Core concepts",
      weight: 1,
      score: 95,
      level: "Exemplary",
      evidence: [
        "I would ask which report, which format, who has permissions to see which data, and when they need it",
      ],
      rationale: "Systematic discovery and confirmation.",
    },
    {
      competency: "ai_literacy",
      name: "AI literacy",
      weight: 1,
      score: 70,
      level: "Developing",
      evidence: [
        "I would check whether it exists before using it.",
        "An AI might write a date check with >= instead of >",
      ],
      rationale: "Weak first answer; strong adaptive follow-up (40% / 60%).",
    },
    {
      competency: "soft_skills",
      name: "Soft skills",
      weight: 1,
      score: 93,
      level: "Exemplary",
      evidence: ["I would list each change, ask the client to prioritise, and explain the trade-off"],
      rationale: "Clear scope management.",
    },
    {
      competency: "security_awareness",
      name: "Security awareness",
      weight: 1,
      score: 91,
      level: "Exemplary",
      evidence: ["I would not click the link or reply"],
      rationale: "Reports phishing; never shares credentials.",
    },
    {
      competency: "professional_ownership",
      name: "Professional ownership",
      weight: 1,
      score: 94,
      level: "Exemplary",
      evidence: ["I would tell my mentor early and be transparent that the change was AI-assisted"],
      rationale: "Early, transparent, owns the fix.",
    },
  ];
  await createJudgement({
    userId: linh.id,
    module: "A",
    comps: vivaComps,
    at: day("2026-09-03"),
    vivaId: linhViva.id,
  });

  // Stage B: play Linh's scripted sessions through the real engine and judges.
  const linhPacks: Record<string, string> = {};
  for (const script of linhScripts) {
    const at = day(script.date);
    const sessionId = await sim.startSession(linh.id, scenarioIds[script.slug]!);
    for (const q of script.assistant) await sim.askAssistant(linh.id, sessionId, q);
    for (const m of script.client) await sim.sendClientMessage(linh.id, sessionId, m);
    for (const [artifactId, line, text] of script.comments)
      await sim.addArtifactComment(linh.id, sessionId, artifactId, line, text);
    for (const a of script.actions) await sim.takeAction(linh.id, sessionId, a);
    if (script.senior) await sim.sendSeniorMessage(linh.id, sessionId, script.senior, true);
    await sim.submitRestatement(linh.id, sessionId, script.restatement);
    const judgementId = await sim.endSession(linh.id, sessionId);

    // Backdate everything to the real journey dates.
    const msgs = await prisma.simMessage.findMany({ where: { sessionId }, orderBy: { createdAt: "asc" } });
    for (const [i, m] of msgs.entries())
      await prisma.simMessage.update({
        where: { id: m.id },
        data: { createdAt: new Date(at.getTime() + i * 60_000) },
      });
    await prisma.artifactComment.updateMany({ where: { sessionId }, data: { createdAt: at } });
    await prisma.simSession.update({
      where: { id: sessionId },
      data: { startedAt: at, endedAt: new Date(at.getTime() + 2 * 3_600_000) },
    });
    await prisma.judgement.update({
      where: { id: judgementId },
      data: { createdAt: new Date(at.getTime() + 2 * 3_600_000) },
    });
    await prisma.auditLog.updateMany({ where: { entityId: judgementId }, data: { createdAt: at } });
    const pack = await prisma.evidencePack.findFirstOrThrow({ where: { sessionId } });
    await prisma.evidencePack.update({
      where: { id: pack.id },
      data: {
        ...script.pack,
        status: "APPROVED",
        submittedAt: addDays(at, 1),
        reviewedAt: addDays(at, 2),
        mentorComment: "Well structured, verification is concrete.",
        createdAt: at,
      },
    });
    linhPacks[script.slug] = pack.id;
    const j = await prisma.judgement.findUniqueOrThrow({ where: { id: judgementId } });
    console.log(
      `[seed] Linh ${script.slug}: ${j.overallScore} (${j.grade}) ${j.passed ? "PASSED" : "not passed"}${j.valid ? "" : " INVALID"}`,
    );
  }
  // Negative example in Linh's own history: a rushed first attempt at B1, before her A+ run.
  {
    const b1 = scenarios.find((x) => x.slug === "b1-retail-sales-report")!;
    const at = day("2026-09-05");
    const first = await playScript(linh.id, generateScript(b1, 0.3, "2026-09-05"), at, scenarioIds);
    await prisma.evidencePack.delete({ where: { id: first.packId } });
    const j = await prisma.judgement.findUniqueOrThrow({ where: { id: first.judgementId } });
    console.log(`[seed] Linh first B1 attempt (negative example): ${j.overallScore} (${j.grade})`);
  }
  await passedExplain(linh.id, linhPacks["b3-retail-broken-report"]!, day("2026-09-24"), [
    {
      reference: 'res.setHeader("Content-Disposition", `attachment; filename=${filename}`);',
      question:
        "About the Content-Disposition line: why did it break only for store 27, and how does your fix work?",
      answer:
        "Store 27 was renamed on Monday to a name with Vietnamese accents, and HTTP headers must be ASCII, so the server threw when it built the header. I encode the name with filename*=UTF-8'' and keep an ASCII fallback, which means every store name works; I proved it with a test using the real store name.",
    },
    {
      reference: "UPDATE sales SET amount = 0 WHERE amount IS NULL;",
      question: "Why did you reject the AI's SQL fix?",
      answer:
        "It would change live revenue data, turning unknown amounts into zero, so reports would look fine but be wrong. It also did not match the symptom, because only one store failed, so it was not the root cause.",
    },
  ]);

  // Stage C: logistics client.
  const client = "SwiftLogix Logistics (synthetic)";
  const linhTasks: {
    type: TaskType;
    title: string;
    start: string;
    end: string;
    rounds: number;
    majPre: number;
    minPre: number;
    majPost: number;
    minPost: number;
    fb: number;
    comment: string;
    pack: Record<string, string>;
  }[] = [
    {
      type: "SHADOW",
      title: "Investigate 'drivers are complaining the app is lagging'",
      start: "2026-09-28",
      end: "2026-10-14",
      rounds: 0,
      majPre: 0,
      minPre: 0,
      majPost: 0,
      minPost: 0,
      fb: 4,
      comment:
        "Linh shadowed the investigation and documented it clearly. Root cause: map tiles re-downloading on every screen change.",
      pack: {
        understanding:
          "Drivers said the app 'lags'. The real need was to find when and where: it was slow when switching between the delivery list and the map, mostly on older Android phones.",
        clarifications:
          "Q (senior to client): Which screens are slow and on which phones? A: Switching to the map, on older Android phones.\nQ: Since when? A: Since the 3.2 release.",
        aiGenerated:
          "Asked the AI assistant for common causes of map screen lag in React Native; it suggested tile caching, re-renders and large images.",
        verification:
          "Watched the senior profile the app on a test device; confirmed tiles were re-downloaded on every navigation using the network inspector, and reproduced it on a test build.",
        changes:
          "Shadowing only: I wrote the investigation notes and the reproduction steps that went into the ticket.",
        risks: "Fix depends on cache size limits on low-storage phones; assumed 50 MB is acceptable.",
      },
    },
    {
      type: "CO_LEAD",
      title: "Add a button so drivers can report a failed delivery with a photo",
      start: "2026-10-19",
      end: "2026-11-10",
      rounds: 2,
      majPre: 1,
      minPre: 2,
      majPost: 0,
      minPost: 1,
      fb: 5,
      comment:
        "Linh spotted that photos taken without signal were silently lost, and fixed it with an offline upload queue before release. Accepted first time.",
      pack: {
        understanding:
          "Drivers need to mark a delivery as failed with a reason and a photo as proof (closed shop, wrong address), even with poor mobile signal.",
        clarifications:
          "Q: Is the photo mandatory? A: Yes for 'recipient absent', optional otherwise.\nQ: What happens with no signal? A: It must still work; drivers are often in basements.\nQ: Max photo size? A: Compress to under 1 MB.",
        aiGenerated:
          "AI generated the upload component and the API endpoint. Prompt: 'React Native button that takes a photo and uploads it with a failed-delivery reason'.",
        verification:
          "Tested on a real device in airplane mode: the AI version lost the photo when the upload failed (major defect). After my fix, ran 20 offline/online toggles and checked every photo arrived exactly once; added unit tests for the retry queue and for duplicate uploads.",
        changes:
          "Added a persistent offline upload queue with retries and an idempotency key so retries never create duplicates; compressed photos before upload.",
        risks: "Queue size on phones with very little storage; retry backoff not yet tuned for long outages.",
      },
    },
    {
      type: "LEAD",
      title: "Proof-of-delivery e-signature capture (owned end to end)",
      start: "2026-11-16",
      end: "2026-12-08",
      rounds: 1,
      majPre: 0,
      minPre: 1,
      majPost: 0,
      minPost: 0,
      fb: 5,
      comment: "Delivered end to end with clear updates. We'd like Linh on the next phase.",
      pack: {
        understanding:
          "The client needs recipients to sign on the driver's phone, stored with the delivery as legal proof, and visible to dispatchers.",
        clarifications:
          "Q: Legal requirements for signatures? A: Timestamp, GPS and driver ID must be stored with it.\nQ: Who can view signatures? A: Dispatchers of the same depot only.",
        aiGenerated:
          "AI drafted the signature canvas component and the storage API; logged prompts in the ticket.",
        verification:
          "Tested offline capture, depot-level access (dispatcher of depot A gets 403 for depot B), and signature rendering on three phone sizes; added API tests for permissions.",
        changes:
          "Replaced an AI-suggested canvas library that does not exist with react-native-signature-canvas; added server-side depot permission checks.",
        risks: "Signature retention period not yet confirmed by the client's legal team.",
      },
    },
  ];
  for (const t of linhTasks) {
    const task = await prisma.stageCTask.create({
      data: {
        userId: linh.id,
        loggedById: minh.id,
        type: t.type,
        title: t.title,
        client,
        startDate: day(t.start),
        deliveredDate: day(t.end),
        reviewRounds: t.rounds,
        majorDefectsPre: t.majPre,
        minorDefectsPre: t.minPre,
        majorDefectsPost: t.majPost,
        minorDefectsPost: t.minPost,
        accepted: true,
        firstPassAccepted: true,
        clientFeedbackScore: t.fb,
        clientFeedbackComment: t.comment,
        moreWorkGiven: true,
        createdAt: day(t.end),
      },
    });
    const pack = await packFor(
      linh.id,
      `${t.type.replace("_", "-")} · ${t.title}`,
      day(t.end),
      { stageCTaskId: task.id },
      "APPROVED",
      t.pack,
    );
    if (t.type === "CO_LEAD") {
      await passedExplain(linh.id, pack.id, day(t.end), [
        {
          reference: "Offline upload queue with idempotency key",
          question: "Why does your upload queue need an idempotency key?",
          answer:
            "Because a retry can happen after the server already saved the photo but the phone never got the response, so without a key the same failed delivery would get two photos; the key lets the server ignore the duplicate.",
        },
      ]);
    }
  }
  const linhTfad = computeTfad(linhStart, await prisma.stageCTask.findMany({ where: { userId: linh.id } }));
  await prisma.user.update({
    where: { id: linh.id },
    data: { tfadDays: linhTfad?.days ?? null, tfadTaskId: linhTfad?.taskId ?? null },
  });
  console.log(`[seed] Linh TFAD: ${linhTfad?.days} working days`);

  // ---------- Synthetic freshers ----------
  interface Spec {
    name: string;
    batch: "b1" | "b2";
    stage: StageId;
    skill: number;
    mentor: "minh" | "thu";
    special?: "viva-fail" | "two-c" | "pending-pack" | "training-in-progress";
  }
  const specs: Spec[] = [
    { name: "Nguyen Van Hoang", batch: "b2", stage: "A", skill: 0.25, mentor: "minh", special: "viva-fail" },
    {
      name: "Le Thi Mai",
      batch: "b2",
      stage: "A",
      skill: 0.4,
      mentor: "thu",
      special: "training-in-progress",
    },
    { name: "Tran Minh Tuan", batch: "b2", stage: "B", skill: 0.2, mentor: "minh", special: "two-c" },
    { name: "Pham Bao Ngoc", batch: "b2", stage: "B", skill: 0.65, mentor: "minh", special: "pending-pack" },
    { name: "Vo Quoc Bao", batch: "b2", stage: "C1", skill: 0.55, mentor: "thu" },
    { name: "Dang Thu Ha", batch: "b2", stage: "C1", skill: 0.7, mentor: "minh" },
    { name: "Bui Duc Anh", batch: "b2", stage: "C2", skill: 0.45, mentor: "thu" },
    { name: "Do Hai Yen", batch: "b2", stage: "C2", skill: 0.75, mentor: "minh" },
    { name: "Huynh Gia Huy", batch: "b2", stage: "C3", skill: 0.6, mentor: "thu" },
    { name: "Ngo Phuong Thao", batch: "b2", stage: "CUSTOMER_READY", skill: 0.85, mentor: "thu" },
    { name: "Truong Nhat Nam", batch: "b2", stage: "CUSTOMER_READY", skill: 0.95, mentor: "minh" },
    ...[
      ["Phan Thanh Son", 0.9],
      ["Ly My Duyen", 0.8],
      ["Mai Xuan Truong", 0.35],
      ["Cao Thi Lan", 0.7],
      ["Ha Minh Khoa", 0.55],
      ["Dinh Ngoc Anh", 0.95],
      ["Lam Quang Vinh", 0.25],
      ["Kieu Bao Tran", 0.6],
      ["Chau Duc Thinh", 0.45],
      ["Ton Nu Hoa", 0.85],
    ].map(([name, skill]) => ({
      name: name as string,
      batch: "b1" as const,
      stage: (skill as number) < 0.4 ? ("C3" as StageId) : ("CUSTOMER_READY" as StageId),
      skill: skill as number,
      mentor: "thu" as const,
    })),
  ];

  const openReviews: Prisma.ReviewItemCreateManyInput[] = [];
  let tuan: { id: string; mentorId: string; at: Date } | undefined;
  const allFreshers: { id: string; stage: StageId; batchId: string }[] = [
    { id: linh.id, stage: "C3", batchId: batch2.id },
  ];

  for (const [specIndex, spec] of specs.entries()) {
    const start = spec.batch === "b1" ? day("2026-03-02") : day("2026-08-17");
    const mentorId = spec.mentor === "minh" ? minh.id : thu.id;
    const slow = 1.4 - spec.skill * 0.6; // lower skill → longer stages
    const stageIdx = STAGES.indexOf(spec.stage);
    const timeline: { stage: StageId; enteredAt: Date; exitedAt: Date | null }[] = [];
    let cursor = start;
    const durations: Record<string, number> = { A: 19, B: 18, C1: 18, C2: 24, C3: 20 };
    for (let i = 0; i <= stageIdx; i++) {
      const st = STAGES[i]!;
      const isCurrent = i === stageIdx;
      const len = Math.round(durations[st] ? durations[st]! * slow + between(-2, 3) : 0);
      const exit = isCurrent ? null : addDays(cursor, len);
      timeline.push({ stage: st, enteredAt: cursor, exitedAt: exit });
      if (exit) cursor = addDays(exit, 3);
    }
    const stageAt = (s: StageId) => timeline.find((t) => t.stage === s);
    const email = `${spec.name.toLowerCase().replace(/[^a-z]+/g, ".")}@zerotopremium.dev`;
    const u = await prisma.user.create({
      data: {
        email,
        name: spec.name,
        role: "FRESHER",
        stage: spec.stage as Stage,
        stageEnteredAt: timeline[timeline.length - 1]!.enteredAt,
        startDate: start,
        batchId: spec.batch === "b1" ? batch1.id : batch2.id,
        mentorId,
        passwordHash: defaultHash,
      },
    });
    allFreshers.push({ id: u.id, stage: spec.stage, batchId: spec.batch === "b1" ? batch1.id : batch2.id });
    if (spec.name === "Tran Minh Tuan")
      tuan = { id: u.id, mentorId, at: addDays(timeline[timeline.length - 1]!.enteredAt, 14) };
    await recordStages(u.id, mentorId, timeline);
    await seedTraining(
      u.id,
      DOMAIN_KEYS[specIndex % DOMAIN_KEYS.length]!,
      start,
      spec.special === "training-in-progress" ? "domain-partial" : "complete",
    );

    // Stage A viva
    if (spec.special === "viva-fail") {
      const v = await prisma.vivaSession.create({
        data: {
          userId: u.id,
          status: "COMPLETED",
          startedAt: addDays(start, 18),
          completedAt: addDays(start, 18),
          turns: [],
        },
      });
      await createJudgement({
        userId: u.id,
        module: "A",
        comps: vivaCompetencies(64),
        at: addDays(start, 18),
        vivaId: v.id,
      });
    }
    if (stageIdx >= 1) {
      const at = addDays(stageAt("B")!.enteredAt, -2);
      const v = await prisma.vivaSession.create({
        data: { userId: u.id, status: "COMPLETED", startedAt: at, completedAt: at, turns: [] },
      });
      await createJudgement({
        userId: u.id,
        module: "A",
        comps: vivaCompetencies(Math.round(78 + spec.skill * 15)),
        at,
        vivaId: v.id,
      });
    }

    // Stage B simulator sessions
    if (stageIdx >= 1) {
      const modules =
        stageIdx >= 2
          ? ["B1", "B2", "B3"]
          : spec.special === "two-c" || spec.special === "pending-pack"
            ? ["B1", "B2"]
            : ["B1"];
      for (const [mi, m] of modules.entries()) {
        const scenario = byModule(m)[(spec.name.length + mi) % byModule(m).length]!;
        const at = addDays(stageAt("B")!.enteredAt, 3 + mi * 5);
        // A real transcript, played through the engine and judges at this fresher's quality level.
        const quality =
          spec.special === "two-c"
            ? [0.4, 0.35][mi]!
            : stageIdx >= 2
              ? 0.5 + spec.skill * 0.45
              : 0.45 + spec.skill * 0.4;
        let script = generateScript(scenario, quality, at.toISOString().slice(0, 10));
        let played = await playScript(u.id, script, at, scenarioIds);
        // Freshers past Stage B must have passed it: a failed attempt stays in their history as a
        // negative example, followed by a stronger retake two days later.
        for (let retry = 1; stageIdx >= 2 && retry <= 3; retry++) {
          const first = await prisma.judgement.findUniqueOrThrow({ where: { id: played.judgementId } });
          if (first.passed) break;
          await prisma.evidencePack.delete({ where: { id: played.packId } });
          const retakeAt = addDays(at, 2 * retry);
          script = generateScript(
            scenario,
            Math.min(1, quality + 0.15 * retry),
            retakeAt.toISOString().slice(0, 10),
          );
          played = await playScript(u.id, script, retakeAt, scenarioIds);
        }
        const session = { id: played.sessionId };
        const panel =
          spec.special === "two-c" && m === "B2"
            ? {
                model: "groq:llama-3.3-70b-versatile",
                scores: Object.fromEntries(scenario.rubric.competencies.map((c) => [c.id, 82])),
                maxDiff: 21,
                disagreement: true,
              }
            : undefined;
        const j = panel
          ? await prisma.judgement.update({
              where: { id: played.judgementId },
              data: { panel: panel as Prisma.InputJsonValue },
            })
          : await prisma.judgement.findUniqueOrThrow({ where: { id: played.judgementId } });
        const pendingPack = spec.special === "pending-pack" && m === "B2";
        const pack = await prisma.evidencePack.update({
          where: { id: played.packId },
          data: {
            ...script.pack,
            title: `${m} · ${scenario.title}`,
            status: pendingPack ? "SUBMITTED" : "APPROVED",
            submittedAt: at,
            reviewedAt: pendingPack ? null : addDays(at, 1),
            mentorComment: pendingPack
              ? null
              : j.passed
                ? "Clear and well verified."
                : "Thin verification: test it before you call it done.",
            createdAt: at,
          },
        });
        if (pendingPack)
          openReviews.push({
            type: "EVIDENCE_PACK",
            fresherId: u.id,
            refId: pack.id,
            summary: `Evidence pack submitted: ${m} · ${scenario.title}`,
            createdAt: addDays(at, 1),
          });
        if (panel)
          openReviews.push({
            type: "JUDGE_DISAGREEMENT",
            fresherId: u.id,
            refId: j.id,
            summary: `Judges disagree by 21 points on ${m} (gemini:gemini-2.5-flash vs groq:llama-3.3-70b-versatile)`,
            createdAt: at,
          });
        if (spec.special === "two-c" && m === "B2") {
          const check = await prisma.explainCheck.create({
            data: {
              userId: u.id,
              evidencePackId: pack.id,
              sessionId: session.id,
              status: "FLAGGED",
              createdAt: at,
              completedAt: at,
              questions: [
                {
                  id: "q1",
                  focus: "AI-generated cron schedule",
                  question:
                    'About "cron.schedule(\\"0 7 * * 1\\", ...)": in your own words, why does this matter and how did you confirm it?',
                  reference: 'cron.schedule("0 7 * * 1", async () => {',
                  aiText: "",
                  answer:
                    "Every Monday at 07:00 the job emails the weekly sales report to all store managers.",
                  verdict: "pasted",
                  reason: "78% of the answer matches the AI output word-for-word.",
                },
              ] as unknown as Prisma.InputJsonValue,
            },
          });
          openReviews.push({
            type: "EXPLAIN_FLAG",
            fresherId: u.id,
            refId: check.id,
            summary: "Explain-it check flagged: pasted",
            createdAt: at,
          });
        }
        if (mi === 0 && stageIdx >= 2) await passedExplain(u.id, pack.id, at);
      }
    }

    // Stage C tasks
    const tasks: Prisma.StageCTaskCreateManyInput[] = [];
    const mk = (
      type: TaskType,
      title: string,
      s: StageId,
      quality: { forceAccept?: boolean; delivered?: boolean },
    ) => {
      const st = stageAt(s)!;
      const startDate = addDays(st.enteredAt, 1);
      const delivered =
        quality.delivered === false
          ? null
          : st.exitedAt
            ? addDays(st.exitedAt, -2)
            : addDays(st.enteredAt, 14);
      const good = quality.forceAccept || rand() < 0.35 + spec.skill * 0.6;
      const rounds = type === "SHADOW" ? 0 : good ? (spec.skill > 0.7 ? 1 : int(1, 2)) : 3;
      const majPost = type === "SHADOW" || good ? 0 : rand() < 0.5 ? 1 : 0;
      const fb = Math.max(1, Math.min(5, Math.round(2.6 + spec.skill * 2.4 + between(-0.6, 0.6))));
      tasks.push({
        userId: u.id,
        loggedById: mentorId,
        type,
        title,
        client: [
          "SwiftLogix Logistics (synthetic)",
          "Sakura Motors (synthetic)",
          "Lotus Family Clinics (synthetic)",
          "FreshMart Retail (synthetic)",
        ][int(0, 3)]!,
        startDate,
        deliveredDate: delivered,
        reviewRounds: rounds,
        majorDefectsPre: int(0, spec.skill > 0.6 ? 1 : 2),
        minorDefectsPre: int(0, 3),
        majorDefectsPost: majPost,
        minorDefectsPost: good ? int(0, 1) : int(1, 3),
        accepted: delivered !== null && (type === "SHADOW" || rounds <= 3),
        firstPassAccepted: delivered !== null && type !== "SHADOW" && good && rand() < 0.4 + spec.skill * 0.5,
        clientFeedbackScore: delivered ? (quality.forceAccept ? Math.max(4, fb) : fb) : null,
        clientFeedbackComment: delivered
          ? fb >= 4
            ? "Good work, clear communication."
            : "Needed several review rounds."
          : null,
        moreWorkGiven: delivered !== null && (quality.forceAccept || fb >= 4),
        createdAt: delivered ?? startDate,
      });
    };
    if (stageIdx >= 2) mk("SHADOW", "Shadow: production incident triage", "C1", {});
    if (stageIdx >= 3)
      mk("CO_LEAD", "Co-lead: export report as Excel", "C2", {
        forceAccept: spec.stage === "CUSTOMER_READY" || spec.skill >= 0.5,
      });
    if (stageIdx >= 3 && spec.skill < 0.5 && stageIdx >= 4)
      mk("CO_LEAD", "Co-lead: notification settings page", "C2", { forceAccept: true });
    if (stageIdx >= 4)
      mk("LEAD", "Lead: customer feedback form", "C3", {
        forceAccept: spec.stage === "CUSTOMER_READY",
        delivered: spec.stage === "CUSTOMER_READY" || spec.batch === "b1",
      });
    if (spec.stage === "CUSTOMER_READY") mk("LEAD", "Lead: invoice PDF archive", "C3", { forceAccept: true });
    for (const t of tasks) {
      const task = await prisma.stageCTask.create({ data: t });
      if (t.deliveredDate)
        await packFor(u.id, `${t.type} · ${t.title}`, t.deliveredDate as Date, { stageCTaskId: task.id });
    }
    const created = await prisma.stageCTask.findMany({ where: { userId: u.id } });
    const tfad = computeTfad(start, created);
    if (tfad)
      await prisma.user.update({
        where: { id: u.id },
        data: { tfadDays: tfad.days, tfadTaskId: tfad.taskId },
      });
  }
  // Negative example for mentors: Tuan's latest B1 retry, played through the real engine.
  if (tuan) {
    const { judgementId, packId } = await playScript(tuan.id, tuanNegativeScript, tuan.at, scenarioIds);
    await prisma.evidencePack.update({
      where: { id: packId },
      data: { ...tuanNegativeScript.pack, status: "SUBMITTED", submittedAt: addDays(tuan.at, 1) },
    });
    openReviews.push({
      type: "EVIDENCE_PACK",
      fresherId: tuan.id,
      refId: packId,
      summary: "Evidence pack submitted: B1 retry · Daily sales report (negative example)",
      createdAt: addDays(tuan.at, 1),
    });
    const j = await prisma.judgement.findUniqueOrThrow({ where: { id: judgementId } });
    console.log(
      `[seed] Tuan negative example B1: ${j.overallScore} (${j.grade}) ${j.passed ? "PASSED" : "not passed"}`,
    );
  }
  await prisma.reviewItem.createMany({ data: openReviews });

  // ---------- Alumni feedback ----------
  const freshers = await prisma.user.findMany({ where: { role: "FRESHER" } });
  let tipN = 0;
  for (const f of freshers) {
    const idx = STAGES.indexOf(f.stage as StageId);
    const completed = [
      idx > 0 && "A",
      idx > 1 && "B1",
      idx > 1 && "B2",
      idx > 1 && "B3",
      idx > 2 && "C1",
      idx > 3 && "C2",
      idx > 4 && "C3",
    ].filter(Boolean) as string[];
    for (const m of completed) {
      const pool = TIPS[m]!;
      const tip = pool[tipN++ % pool.length]!;
      const base = { A: 3.6, B1: 4.2, B2: 4.5, B3: 4.7, C1: 3.9, C2: 4.4, C3: 4.3 }[m] ?? 4;
      const usefulness = Math.max(1, Math.min(5, Math.round(base + between(-0.9, 0.7))));
      const fb = await prisma.moduleFeedback.create({
        data: {
          userId: f.id,
          batchId: f.batchId!,
          module: m,
          usefulness,
          tip,
          createdAt: addDays(f.stageEnteredAt, -1),
        },
      });
      await setFeedbackEmbedding(fb.id, `${m} ${tip}`);
    }
  }

  // A brand-new joiner who has not done the security induction yet (shows the gate in the demo).
  const newJoiner = await prisma.user.create({
    data: {
      email: "vy.new@zerotopremium.dev",
      name: "Nguyen Thi Thao Vy",
      role: "FRESHER",
      stage: "A",
      stageEnteredAt: day("2026-12-14"),
      startDate: day("2026-12-14"),
      batchId: batch2.id,
      mentorId: minh.id,
      passwordHash: defaultHash,
    },
  });
  await recordStages(newJoiner.id, minh.id, [{ stage: "A", enteredAt: day("2026-12-14"), exitedAt: null }]);
  await seedTraining(newJoiner.id, null, day("2026-12-14"), "none");

  const counts = await Promise.all([
    prisma.user.count(),
    prisma.judgement.count(),
    prisma.stageCTask.count(),
    prisma.moduleFeedback.count(),
    prisma.reviewItem.count({ where: { status: "OPEN" } }),
  ]);
  console.log(
    `[seed] done: ${counts[0]} users, ${counts[1]} judgements, ${counts[2]} Stage C tasks, ${counts[3]} feedback entries, ${counts[4]} open reviews`,
  );
  console.log(
    `[seed] demo logins: ${linh.email} / ${env("DEMO_FRESHER_PASSWORD", "linh-demo-123")}, ${minh.email} / ${env("DEMO_MENTOR_PASSWORD", "minh-demo-123")}, ${env("DEMO_ADMIN_EMAIL", "admin@zerotopremium.dev")} / ${env("DEMO_ADMIN_PASSWORD", "admin-demo-123")}`,
  );
  void iso;
}

export async function runSeed() {
  try {
    await main();
  } finally {
    await prisma.$disconnect();
  }
}
