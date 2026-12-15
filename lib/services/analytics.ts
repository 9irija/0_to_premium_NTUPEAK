import { prisma } from "@/lib/db";
import type { StageId } from "@/lib/domain/config";
import type { MetricsBatch, MetricsFresher } from "@/lib/domain/metrics";

/** Load freshers in the shape the pure metric functions expect. */
export async function loadMetricsFreshers(
  where: { batchId?: string; mentorId?: string } = {},
): Promise<MetricsFresher[]> {
  const users = await prisma.user.findMany({
    where: {
      role: "FRESHER",
      ...(where.batchId ? { batchId: where.batchId } : {}),
      ...(where.mentorId ? { mentorId: where.mentorId } : {}),
    },
    include: { stageCTasks: true, stageHistory: true },
    orderBy: { name: "asc" },
  });
  const judgements = await prisma.judgement.findMany({
    where: { userId: { in: users.map((u) => u.id) }, module: { in: ["B1", "B2", "B3"] }, valid: true },
    select: { userId: true, module: true, overallScore: true },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    batchId: u.batchId,
    stage: u.stage as StageId,
    tfadDays: u.tfadDays,
    simScores: judgements
      .filter((j) => j.userId === u.id)
      .map((j) => ({ module: j.module, overall: j.overallScore })),
    tasks: u.stageCTasks,
    stageHistory: u.stageHistory.map((h) => ({
      stage: h.stage as StageId,
      enteredAt: h.enteredAt,
      exitedAt: h.exitedAt,
    })),
  }));
}

export async function loadBatches(): Promise<MetricsBatch[]> {
  return prisma.batch.findMany({
    orderBy: { startDate: "asc" },
    select: { id: true, name: true, startDate: true, isHistorical: true, baselineTfadDays: true },
  });
}
