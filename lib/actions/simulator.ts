"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/rbac";
import * as sim from "@/lib/services/simulator";
import { run } from "./result";
import { isSecurityPassed } from "@/lib/services/training";

export async function startSimAction(scenarioId: string) {
  const user = await requireRole("FRESHER");
  if (!(await isSecurityPassed(user.id))) redirect("/fresher/training/security");
  const id = await sim.startSession(user.id, scenarioId);
  redirect(`/fresher/simulator/${id}`);
}

export async function sendClientAction(sessionId: string, text: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    const r = await sim.sendClientMessage(user.id, sessionId, text);
    return { revealed: r.revealed.length };
  });
}

export async function sendSideAction(
  sessionId: string,
  channel: "INBOX" | "SENIOR" | "AI",
  text: string,
  escalate = false,
) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    if (channel === "INBOX") await sim.sendInboxMessage(user.id, sessionId, text);
    else if (channel === "SENIOR") await sim.sendSeniorMessage(user.id, sessionId, text, escalate);
    else await sim.askAssistant(user.id, sessionId, text);
    return undefined;
  });
}

export async function commentArtifactAction(
  sessionId: string,
  artifactId: string,
  line: number,
  comment: string,
) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    await sim.addArtifactComment(user.id, sessionId, artifactId, line, comment);
    return undefined;
  });
}

export async function takeActionAction(sessionId: string, actionId: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    await sim.takeAction(user.id, sessionId, actionId);
    return undefined;
  });
}

export async function saveNotesAction(sessionId: string, notes: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    await sim.saveNotes(user.id, sessionId, notes);
    return undefined;
  });
}

export async function restateAction(sessionId: string, text: string) {
  return run(async () => {
    const user = await requireRole("FRESHER");
    await sim.submitRestatement(user.id, sessionId, text);
    return undefined;
  });
}

export async function endSimAction(sessionId: string) {
  const result = await run(async () => {
    const user = await requireRole("FRESHER");
    return sim.endSession(user.id, sessionId);
  });
  if (!result.ok) return result;
  revalidatePath("/fresher");
  redirect(`/fresher/simulator/${sessionId}/debrief`);
}
