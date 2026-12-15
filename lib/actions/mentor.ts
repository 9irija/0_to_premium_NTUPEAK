"use server";

import { revalidatePath } from "next/cache";
import { assertFresherAccess, requireRole } from "@/lib/auth/rbac";
import { prisma } from "@/lib/db";
import { approveAdvancement } from "@/lib/services/readiness";
import { logTask, stageCTaskSchema, updateTask } from "@/lib/services/stage-c";
import { confirmJudgement, overrideScore } from "@/lib/services/overrides";
import { run } from "./result";

export async function approveStageAction(fresherId: string, comment: string) {
  return run(async () => {
    const user = await requireRole("MENTOR", "ADMIN");
    await assertFresherAccess(user, fresherId);
    const next = await approveAdvancement(user.id, fresherId, comment);
    revalidatePath(`/mentor/freshers/${fresherId}`);
    return next;
  });
}

export async function logTaskAction(fresherId: string, input: unknown, taskId?: string) {
  return run(async () => {
    const user = await requireRole("MENTOR", "ADMIN");
    await assertFresherAccess(user, fresherId);
    const parsed = stageCTaskSchema.parse(input);
    if (taskId) {
      const t = await prisma.stageCTask.findUniqueOrThrow({ where: { id: taskId } });
      if (t.userId !== fresherId) throw new Error("Task mismatch");
      const tfad = await updateTask(user.id, taskId, parsed);
      revalidatePath(`/mentor/freshers/${fresherId}`);
      return { tfadDays: tfad?.days ?? null };
    }
    const r = await logTask(user.id, fresherId, parsed);
    revalidatePath(`/mentor/freshers/${fresherId}`);
    return { tfadDays: r.tfad?.days ?? null };
  });
}

export async function overrideAction(
  judgementId: string,
  competency: string | null,
  score: number,
  comment: string,
) {
  return run(async () => {
    const user = await requireRole("MENTOR", "ADMIN");
    const j = await prisma.judgement.findUniqueOrThrow({ where: { id: judgementId } });
    await assertFresherAccess(user, j.userId);
    const r = await overrideScore(user.id, judgementId, competency, score, comment);
    revalidatePath(`/mentor/judgements/${judgementId}`);
    return { overall: r.overall, grade: r.grade, passed: r.passed };
  });
}

export async function confirmJudgementAction(judgementId: string, comment: string) {
  return run(async () => {
    const user = await requireRole("MENTOR", "ADMIN");
    const j = await prisma.judgement.findUniqueOrThrow({ where: { id: judgementId } });
    await assertFresherAccess(user, j.userId);
    await confirmJudgement(user.id, judgementId, comment);
    revalidatePath(`/mentor/judgements/${judgementId}`);
    return undefined;
  });
}
