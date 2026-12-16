import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { businessRules } from "@/lib/domain/config";
import { clampScore, finalise, passes, gradeFor, type CompetencyResult } from "@/lib/domain/grading";
import { audit } from "./audit";

export class OverrideError extends Error {}

/**
 * Mentor overrides a competency score (or the overall score) with a required comment.
 * The judge's original output stays in originalCompetencies/originalOverall, and every change is audited.
 */
export async function overrideScore(
  mentorId: string,
  judgementId: string,
  competency: string | null,
  newScore: number,
  comment: string,
) {
  if (comment.trim().length < 10)
    throw new OverrideError("A comment of at least 10 characters is required to override a score.");
  if (!Number.isFinite(newScore) || newScore < 0 || newScore > 100)
    throw new OverrideError("Score must be between 0 and 100.");
  const j = await prisma.judgement.findUniqueOrThrow({ where: { id: judgementId } });
  const rule = j.module === "A" ? businessRules.vivaPass : businessRules.stageBPass;
  const comps = j.competencies as unknown as CompetencyResult[];
  let originalScore: number;
  let next: { competencies: CompetencyResult[]; overall: number; grade: string; passed: boolean };
  if (competency) {
    const c = comps.find((x) => x.competency === competency);
    if (!c) throw new OverrideError("Unknown competency.");
    originalScore = c.score;
    next = finalise(
      comps.map((x) =>
        x.competency === competency
          ? {
              ...x,
              score: clampScore(newScore),
              rationale: `${x.rationale} [Mentor override: ${comment.trim()}]`,
            }
          : x,
      ),
      rule,
    );
  } else {
    originalScore = j.overallScore;
    const overall = clampScore(newScore);
    next = {
      competencies: comps,
      overall,
      grade: gradeFor(overall, comps, rule),
      passed: passes(overall, comps, rule),
    };
  }
  await prisma.$transaction(async (tx) => {
    await tx.judgement.update({
      where: { id: judgementId },
      data: {
        competencies: next.competencies as unknown as Prisma.InputJsonValue,
        overallScore: next.overall,
        grade: next.grade,
        passed: next.passed,
        overridden: true,
        valid: true,
      },
    });
    await tx.scoreOverride.create({
      data: {
        judgementId,
        competency,
        originalScore,
        newScore: clampScore(newScore),
        comment: comment.trim(),
        mentorId,
      },
    });
    await tx.reviewItem.updateMany({
      where: { refId: judgementId, status: "OPEN" },
      data: {
        status: "RESOLVED",
        resolvedById: mentorId,
        resolution: "Score reviewed/overridden",
        resolvedAt: new Date(),
      },
    });
    await audit(tx, {
      actorId: mentorId,
      action: "score.override",
      entityType: "Judgement",
      entityId: judgementId,
      before: { competency, score: originalScore, overall: j.overallScore, grade: j.grade, passed: j.passed },
      after: {
        competency,
        score: clampScore(newScore),
        overall: next.overall,
        grade: next.grade,
        passed: next.passed,
      },
      comment,
    });
  });
  return next;
}

/** Mentor confirms a judgement as-is (resolves disagreement / invalid flags without changing scores). */
export async function confirmJudgement(mentorId: string, judgementId: string, comment: string) {
  if (comment.trim().length < 5) throw new OverrideError("Add a short comment.");
  await prisma.$transaction(async (tx) => {
    await tx.judgement.update({ where: { id: judgementId }, data: { valid: true } });
    await tx.reviewItem.updateMany({
      where: { refId: judgementId, status: "OPEN" },
      data: {
        status: "RESOLVED",
        resolvedById: mentorId,
        resolution: "Confirmed by mentor",
        resolvedAt: new Date(),
      },
    });
    await audit(tx, {
      actorId: mentorId,
      action: "score.confirmed",
      entityType: "Judgement",
      entityId: judgementId,
      comment,
    });
  });
}
