import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { readiness } from "@/lib/domain/gates";
import { audit } from "./audit";
import { getFresherSnapshot } from "./snapshot";

export class GateError extends Error {}

/** Stage advancement needs every rule met AND a mentor approval with a comment. Recorded in the audit log. */
export async function approveAdvancement(mentorId: string, fresherId: string, comment: string) {
  if (comment.trim().length < 5) throw new GateError("Add a short approval comment.");
  const snap = await getFresherSnapshot(fresherId);
  const r = readiness(snap);
  if (!r.next) throw new GateError("Already customer-ready.");
  if (!r.allMet)
    throw new GateError(
      `Not all criteria are met: ${r.criteria
        .filter((c) => !c.met)
        .map((c) => c.label)
        .join("; ")}`,
    );
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.stageApproval.create({
      data: {
        userId: fresherId,
        fromStage: r.stage,
        toStage: r.next!,
        approvedById: mentorId,
        comment: comment.trim(),
        checklist: r.criteria as unknown as Prisma.InputJsonValue,
      },
    });
    await tx.stageHistory.updateMany({
      where: { userId: fresherId, stage: r.stage, exitedAt: null },
      data: { exitedAt: now },
    });
    await tx.stageHistory.create({ data: { userId: fresherId, stage: r.next!, enteredAt: now } });
    await tx.user.update({ where: { id: fresherId }, data: { stage: r.next!, stageEnteredAt: now } });
    await audit(tx, {
      actorId: mentorId,
      action: "stage.approved",
      entityType: "User",
      entityId: fresherId,
      before: { stage: r.stage },
      after: { stage: r.next },
      comment,
    });
  });
  return r.next;
}
