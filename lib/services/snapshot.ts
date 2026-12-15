import { prisma } from "@/lib/db";
import { getTrainingState, toTrainingSnapshot } from "./training";
import type { StageId } from "@/lib/domain/config";
import type { FresherSnapshot } from "@/lib/domain/gates";
import { computeTfad } from "@/lib/domain/tfad";
import { audit } from "./audit";

/** Everything the readiness rules need about one fresher, loaded from the database. */
export async function getFresherSnapshot(userId: string): Promise<FresherSnapshot> {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      evidencePacks: { select: { status: true, sessionId: true, stageCTaskId: true } },
      explainChecks: { select: { status: true } },
      stageCTasks: { include: { evidencePack: { select: { id: true, status: true } } } },
    },
  });
  const judgements = await prisma.judgement.findMany({
    where: { userId },
    select: { module: true, passed: true, valid: true, grade: true, overallScore: true, createdAt: true },
  });
  const training = toTrainingSnapshot(await getTrainingState(userId));
  return {
    training,
    stage: u.stage as StageId,
    stageEnteredAt: u.stageEnteredAt,
    judgements,
    evidencePacks: u.evidencePacks,
    explainChecks: u.explainChecks,
    tasks: u.stageCTasks.map((t) => ({
      id: t.id,
      type: t.type,
      title: t.title,
      deliveredDate: t.deliveredDate,
      accepted: t.accepted,
      reviewRounds: t.reviewRounds,
      majorDefectsPost: t.majorDefectsPost,
      clientFeedbackScore: t.clientFeedbackScore,
      moreWorkGiven: t.moreWorkGiven,
      firstPassAccepted: t.firstPassAccepted,
      hasEvidencePack: Boolean(t.evidencePack && t.evidencePack.status !== "DRAFT"),
    })),
  };
}

/** Recompute TFAD automatically whenever Stage C tasks change. */
export async function recomputeTfad(userId: string, actorId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { stageCTasks: true } });
  const result = computeTfad(u.startDate, u.stageCTasks);
  const days = result?.days ?? null;
  if (days !== u.tfadDays || (result?.taskId ?? null) !== u.tfadTaskId) {
    await prisma.user.update({
      where: { id: userId },
      data: { tfadDays: days, tfadTaskId: result?.taskId ?? null },
    });
    await audit(prisma, {
      actorId,
      action: "tfad.computed",
      entityType: "User",
      entityId: userId,
      before: { tfadDays: u.tfadDays },
      after: { tfadDays: days, taskId: result?.taskId ?? null },
    });
  }
  return result;
}
