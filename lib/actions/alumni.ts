"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/rbac";
import { askAlumni, submitFeedback } from "@/lib/services/alumni";
import { run } from "./result";

export async function submitFeedbackAction(module: string, usefulness: number, tip: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    await submitFeedback(user.id, module, usefulness, tip);
    revalidatePath("/fresher/feedback");
    return undefined;
  });
}

export async function askAlumniAction(question: string) {
  return run(async () => {
    const user = await requireRole("FRESHER", "MENTOR", "ADMIN");
    return askAlumni(user.id, question);
  });
}
