import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { loadJudgement } from "@/lib/services/judgement-data";
import { DeterministicDebrief, JudgementSummary, TranscriptView } from "@/components/domain/judgement-view";
import { PageHeader, EmptyState } from "@/components/ui/feedback";
import { buttonVariants } from "@/components/ui/button";

export default async function DebriefPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const user = await requirePageRole("FRESHER");
  const session = await prisma.simSession.findUnique({
    where: { id: sessionId },
    include: {
      judgements: { orderBy: { createdAt: "desc" }, take: 1 },
      evidencePacks: { select: { id: true, status: true } },
      scenario: { select: { title: true, module: true } },
    },
  });
  if (!session || session.userId !== user.id) notFound();
  const judgementId = session.judgements[0]?.id;
  if (!judgementId)
    return (
      <EmptyState
        title="This session has not been judged yet"
        action={
          <Link className={buttonVariants({ size: "sm" })} href={`/fresher/simulator/${sessionId}`}>
            Back to the session
          </Link>
        }
      />
    );
  const loaded = await loadJudgement(judgementId);
  if (!loaded) notFound();
  const pack = session.evidencePacks[0];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Debrief · ${session.scenario.module} · ${session.scenario.title}`}
        description="Evidence-backed scores from the judge pipeline, plus deterministic checks computed from what you actually did."
        actions={
          pack ? (
            <Link className={buttonVariants()} href={`/fresher/evidence/${pack.id}`}>
              {pack.status === "DRAFT" ? "Complete your evidence pack" : "View evidence pack"}
            </Link>
          ) : undefined
        }
      />
      <JudgementSummary j={loaded.data} />
      <DeterministicDebrief det={loaded.data.deterministic} scenario={loaded.scenario} />
      <TranscriptView messages={loaded.raw.session?.messages ?? []} />
    </div>
  );
}
