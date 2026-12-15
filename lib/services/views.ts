import { prisma } from "@/lib/db";
import { getTrainingState } from "./training";
import { FEEDBACK_MODULES, STAGES, type StageId } from "@/lib/domain/config";
import type { CompetencyResult } from "@/lib/domain/grading";
import { scoreToLevel } from "@/lib/domain/grading";

/** Average competency scores across the latest valid judgement of each simulator module. */
export function competencyAverages(
  judgements: { module: string; valid: boolean; createdAt: Date; competencies: unknown }[],
) {
  const latest = new Map<string, (typeof judgements)[number]>();
  for (const j of [...judgements]
    .filter((j) => j.valid && j.module.startsWith("B"))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    if (!latest.has(j.module)) latest.set(j.module, j);
  }
  const acc = new Map<string, { name: string; total: number; n: number }>();
  for (const j of latest.values()) {
    for (const c of j.competencies as CompetencyResult[]) {
      const e = acc.get(c.competency) ?? { name: c.name, total: 0, n: 0 };
      e.total += c.score;
      e.n += 1;
      acc.set(c.competency, e);
    }
  }
  return [...acc.entries()].map(([id, e]) => {
    const score = Math.round(e.total / e.n);
    return { id, name: e.name.replace(" and ", " & "), score, level: scoreToLevel(score) };
  });
}

/** Feedback to-dos for a fresher. */
export async function fresherTodos(userId: string, stage: StageId) {
  const [drafts, changes, explains, feedback] = await Promise.all([
    prisma.evidencePack.findMany({ where: { userId, status: "DRAFT" }, select: { id: true, title: true } }),
    prisma.evidencePack.findMany({
      where: { userId, status: "CHANGES_REQUESTED" },
      select: { id: true, title: true, mentorComment: true },
    }),
    prisma.explainCheck.findMany({ where: { userId, status: "PENDING" }, select: { id: true } }),
    prisma.moduleFeedback.findMany({ where: { userId }, select: { module: true } }),
  ]);
  const idx = STAGES.indexOf(stage);
  const completedModules = FEEDBACK_MODULES.filter((m) => {
    const stageOf: Record<string, number> = { A: 0, B1: 1, B2: 1, B3: 1, C1: 2, C2: 3, C3: 4 };
    return idx > stageOf[m]!;
  });
  const rated = new Set(feedback.map((f) => f.module));
  const t = await getTrainingState(userId);
  const trainingTodos: { href: string; label: string; kind: "training" }[] = [];
  if (!t.securityPassed)
    trainingTodos.push({
      href: "/fresher/training/security",
      label: "Start here: complete the corporate security induction",
      kind: "training",
    });
  else if (stage === "A" && !t.domain)
    trainingTodos.push({
      href: "/fresher/training",
      label: "Choose your domain training track",
      kind: "training",
    });
  else if (stage === "A" && t.domain && !t.domainQuizPassed)
    trainingTodos.push({
      href: `/fresher/training/${t.domain}`,
      label: "Finish your domain track and its knowledge check",
      kind: "training",
    });
  const todos: {
    href: string;
    label: string;
    kind: "training" | "evidence" | "changes" | "explain" | "feedback";
  }[] = [
    ...trainingTodos,
    ...changes.map((p) => ({
      href: `/fresher/evidence/${p.id}`,
      label: `Mentor requested changes: ${p.title}`,
      kind: "changes" as const,
    })),
    ...explains.map((e) => ({
      href: `/fresher/explain/${e.id}`,
      label: "Answer your explain-it check",
      kind: "explain" as const,
    })),
    ...drafts.map((p) => ({
      href: `/fresher/evidence/${p.id}`,
      label: `Complete evidence pack: ${p.title}`,
      kind: "evidence" as const,
    })),
    ...completedModules
      .filter((m) => !rated.has(m))
      .map((m) => ({
        href: "/fresher/feedback",
        label: `Rate module ${m} for the next batch`,
        kind: "feedback" as const,
      })),
  ];
  return todos;
}
