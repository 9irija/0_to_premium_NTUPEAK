import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { getScenarioRow } from "@/lib/services/scenarios";
import { Workspace, type WorkspaceMessage } from "./workspace";

export default async function SessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const user = await requirePageRole("FRESHER");
  const s = await prisma.simSession.findUnique({
    where: { id: sessionId },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      artifactComments: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!s || s.userId !== user.id) notFound();
  if (s.status === "JUDGED") redirect(`/fresher/simulator/${s.id}/debrief`);
  const row = await getScenarioRow(s.scenarioId);
  if (!row) notFound();
  const sc = row.scenario;
  const messages: WorkspaceMessage[] = s.messages.map((m) => ({
    id: m.id,
    sender: m.sender,
    channel: m.channel,
    content: m.content,
    clockMinute: m.clockMinute,
    meta: (m.meta as Record<string, unknown> | null) ?? null,
  }));
  return (
    <Workspace
      sessionId={s.id}
      status={s.status}
      scenario={{
        title: sc.title,
        module: sc.module,
        industry: sc.persona.industry,
        durationMinutes: sc.durationMinutes,
        persona: {
          name: sc.persona.name,
          role: sc.persona.role,
          company: sc.persona.company,
          responsive: sc.persona.responsive,
          cooperative: sc.persona.cooperative,
        },
        artifacts: sc.aiArtifacts.map((a) => ({
          id: a.id,
          title: a.title,
          language: a.language,
          prompt: a.prompt,
          content: a.content,
        })),
        actions: sc.actions.map((a) => ({
          id: a.id,
          label: a.label,
          description: a.description,
          risky: a.risky,
        })),
      }}
      messages={messages}
      clock={s.clockMinutes}
      revealedCount={s.revealedRequirementIds.length}
      notes={s.notes}
      restatement={s.restatement}
      escalated={s.escalatedAtMinute !== null}
      actionsTaken={((s.actions as { actionId: string }[]) ?? []).map((a) => a.actionId)}
      comments={s.artifactComments.map((c) => ({
        id: c.id,
        artifactId: c.artifactId,
        line: c.line,
        comment: c.comment,
      }))}
      voice={process.env.NEXT_PUBLIC_FEATURE_VOICE === "true"}
    />
  );
}
