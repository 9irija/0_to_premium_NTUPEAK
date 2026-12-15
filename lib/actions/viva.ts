"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/rbac";
import * as viva from "@/lib/services/viva";
import { isSecurityPassed } from "@/lib/services/training";
import { run } from "./result";

export async function startVivaAction() {
  const user = await requireRole("FRESHER");
  if (!(await isSecurityPassed(user.id))) redirect("/fresher/training/security");
  const id = await viva.startViva(user.id);
  redirect(`/fresher/viva/${id}`);
}

export async function answerVivaAction(vivaId: string, answer: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    const r = await viva.answerViva(user.id, vivaId, answer);
    revalidatePath(`/fresher/viva/${vivaId}`);
    return r;
  });
}
