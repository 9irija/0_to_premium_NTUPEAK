import { prisma } from "@/lib/db";
import type { CompetencyResult } from "@/lib/domain/grading";
import type { JudgementData } from "@/components/domain/judgement-view";
import { getScenarioRow } from "./scenarios";

export async function loadJudgement(id: string) {
  const j = await prisma.judgement.findUnique({
    where: { id },
    include: {
      overrides: { include: { mentor: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      session: { include: { messages: { orderBy: { createdAt: "asc" } } } },
      viva: true,
    },
  });
  if (!j) return null;
  const scenarioRow = j.session ? await getScenarioRow(j.session.scenarioId) : null;
  const data: JudgementData = {
    id: j.id,
    module: j.module,
    judgeModel: j.judgeModel,
    overallScore: j.overallScore,
    originalOverall: j.originalOverall,
    grade: j.grade,
    passed: j.passed,
    valid: j.valid,
    validationErrors: j.validationErrors,
    overridden: j.overridden,
    competencies: j.competencies as unknown as CompetencyResult[],
    originalCompetencies: j.originalCompetencies as unknown as CompetencyResult[],
    deterministic: j.deterministic as JudgementData["deterministic"],
    panel: (j.panel as JudgementData["panel"]) ?? null,
    overrides: j.overrides.map((o) => ({
      competency: o.competency,
      originalScore: o.originalScore,
      newScore: o.newScore,
      comment: o.comment,
      mentorName: o.mentor.name,
      createdAt: o.createdAt,
    })),
  };
  return { data, raw: j, scenario: scenarioRow?.scenario ?? null };
}
