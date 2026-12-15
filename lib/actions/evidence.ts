"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/rbac";
import { prisma } from "@/lib/db";
import type { PackContent } from "@/lib/ai/judges/evidence";
import * as ev from "@/lib/services/evidence";
import { assertFresherAccess } from "@/lib/auth/rbac";
import { run } from "./result";

export async function savePackAction(packId: string, content: Partial<PackContent>) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    await ev.savePack(user.id, packId, content);
    return undefined;
  });
}

export async function checkPackAction(packId: string, content: Partial<PackContent>) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    await ev.savePack(user.id, packId, content);
    return ev.checkPack(user.id, packId);
  });
}

export async function submitPackAction(packId: string, content: Partial<PackContent>) {
  const r = await run(async () => {
    const user = await requireRole("FRESHER");
    await ev.savePack(user.id, packId, content);
    return ev.submitPack(user.id, packId);
  });
  if (!r.ok) return r;
  revalidatePath("/fresher");
  if (r.data.explainId) redirect(`/fresher/explain/${r.data.explainId}`);
  redirect(`/fresher/evidence/${packId}`);
}

export async function reviewPackAction(
  packId: string,
  decision: "APPROVED" | "CHANGES_REQUESTED",
  comment: string,
) {
  return run(async () => {
    const user = await requireRole("MENTOR", "ADMIN");
    const pack = await prisma.evidencePack.findUniqueOrThrow({ where: { id: packId } });
    await assertFresherAccess(user, pack.userId);
    await ev.reviewPack(user.id, packId, decision, comment);
    revalidatePath("/mentor");
    return undefined;
  });
}

export async function answerExplainAction(checkId: string, questionId: string, answer: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    const r = await ev.answerExplain(user.id, checkId, questionId, answer);
    revalidatePath(`/fresher/explain/${checkId}`);
    return r;
  });
}

export async function resolveExplainAction(checkId: string, pass: boolean, comment: string) {
  return run(async () => {
    const user = await requireRole("MENTOR", "ADMIN");
    const check = await prisma.explainCheck.findUniqueOrThrow({ where: { id: checkId } });
    await assertFresherAccess(user, check.userId);
    await ev.resolveExplainFlag(user.id, checkId, pass, comment);
    revalidatePath("/mentor");
    return undefined;
  });
}
