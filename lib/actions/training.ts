"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/rbac";
import * as training from "@/lib/services/training";
import type { DomainKey } from "@/lib/training/domains";
import { run } from "./result";

type Track = "security" | DomainKey;

const pathFor = (track: Track) =>
  track === "security" ? "/fresher/training/security" : `/fresher/training/${track}`;

export async function completeLessonAction(track: Track, lessonKey: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    const id = await training.completeLesson(user.id, track, lessonKey);
    revalidatePath(pathFor(track));
    revalidatePath("/fresher/training");
    return id;
  });
}

export async function chooseDomainAction(domain: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    const d = await training.chooseDomain(user.id, domain);
    revalidatePath("/fresher/training");
    revalidatePath("/fresher/simulator");
    return d;
  });
}

export async function submitQuizAction(track: Track, answers: Record<string, number | null>) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    const r = await training.submitQuiz(user.id, track, answers);
    revalidatePath(pathFor(track));
    revalidatePath("/fresher/training");
    revalidatePath("/fresher/readiness");
    revalidatePath("/fresher");
    return r;
  });
}
