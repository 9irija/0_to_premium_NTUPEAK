import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "./audit";
import { recomputeTfad } from "./snapshot";

export const stageCTaskSchema = z
  .object({
    type: z.enum(["SHADOW", "CO_LEAD", "LEAD"]),
    title: z.string().trim().min(3).max(200),
    client: z.string().trim().min(2).max(120),
    startDate: z.coerce.date(),
    deliveredDate: z.coerce.date().nullable(),
    reviewRounds: z.coerce.number().int().min(0).max(20),
    majorDefectsPre: z.coerce.number().int().min(0).max(100),
    minorDefectsPre: z.coerce.number().int().min(0).max(100),
    majorDefectsPost: z.coerce.number().int().min(0).max(100),
    minorDefectsPost: z.coerce.number().int().min(0).max(100),
    accepted: z.boolean(),
    firstPassAccepted: z.boolean(),
    clientFeedbackScore: z.coerce.number().int().min(1).max(5).nullable(),
    clientFeedbackComment: z.string().trim().max(2000).nullable(),
    moreWorkGiven: z.boolean(),
  })
  .refine((t) => !t.deliveredDate || t.deliveredDate >= t.startDate, {
    message: "Delivered date must be on or after the start date",
    path: ["deliveredDate"],
  })
  .refine((t) => !t.firstPassAccepted || t.accepted, {
    message: "First-pass acceptance implies accepted",
    path: ["firstPassAccepted"],
  });

export type StageCTaskInput = z.infer<typeof stageCTaskSchema>;

/** Mentor logs a real task. An evidence pack draft is created for the fresher, and TFAD is recomputed. */
export async function logTask(mentorId: string, fresherId: string, input: StageCTaskInput) {
  const task = await prisma.$transaction(async (tx) => {
    const t = await tx.stageCTask.create({ data: { ...input, userId: fresherId, loggedById: mentorId } });
    await tx.evidencePack.create({
      data: {
        userId: fresherId,
        stageCTaskId: t.id,
        title: `${input.type.replace("_", "-")} · ${input.title}`,
      },
    });
    await audit(tx, {
      actorId: mentorId,
      action: "stagec.task_logged",
      entityType: "StageCTask",
      entityId: t.id,
      after: input,
    });
    return t;
  });
  const tfad = await recomputeTfad(fresherId, mentorId);
  return { task, tfad };
}

export async function updateTask(mentorId: string, taskId: string, input: StageCTaskInput) {
  const before = await prisma.stageCTask.findUniqueOrThrow({ where: { id: taskId } });
  await prisma.$transaction(async (tx) => {
    await tx.stageCTask.update({ where: { id: taskId }, data: input });
    await audit(tx, {
      actorId: mentorId,
      action: "stagec.task_updated",
      entityType: "StageCTask",
      entityId: taskId,
      before,
      after: input,
    });
  });
  return recomputeTfad(before.userId, mentorId);
}
