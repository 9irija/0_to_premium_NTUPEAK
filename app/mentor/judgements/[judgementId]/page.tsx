import Link from "next/link";
import { notFound } from "next/navigation";
import { canAccessFresher, requirePageRole } from "@/lib/auth/rbac";
import { prisma } from "@/lib/db";
import { loadJudgement } from "@/lib/services/judgement-data";
import { DeterministicDebrief, JudgementSummary, TranscriptView } from "@/components/domain/judgement-view";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { OverrideForm } from "./override-form";

export default async function JudgementReview({ params }: { params: Promise<{ judgementId: string }> }) {
  const { judgementId } = await params;
  const user = await requirePageRole("MENTOR", "ADMIN");
  const loaded = await loadJudgement(judgementId);
  if (!loaded || !(await canAccessFresher(user, loaded.raw.userId))) notFound();
  const fresher = await prisma.user.findUniqueOrThrow({
    where: { id: loaded.raw.userId },
    select: { name: true, id: true },
  });
  const openItems = await prisma.reviewItem.count({ where: { refId: judgementId, status: "OPEN" } });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${fresher.name} · ${loaded.data.module === "A" ? "Stage A viva" : `${loaded.data.module} · ${loaded.scenario?.title ?? ""}`}`}
        description={
          <Link className="underline" href={`/mentor/freshers/${fresher.id}`}>
            Back to profile
          </Link>
        }
      />
      <JudgementSummary j={loaded.data} />
      <Card>
        <CardHeader>
          <CardTitle>Mentor review</CardTitle>
          <CardDescription>
            Override any score with a required comment. The judge&apos;s original output is kept and every
            change goes to the audit log.
            {openItems ? ` ${openItems} open review item(s) will be resolved.` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OverrideForm
            judgementId={judgementId}
            competencies={loaded.data.competencies.map((c) => ({
              id: c.competency,
              name: c.name,
              score: c.score,
            }))}
            overall={loaded.data.overallScore}
          />
        </CardContent>
      </Card>
      <DeterministicDebrief det={loaded.data.deterministic} scenario={loaded.scenario} />
      <TranscriptView messages={loaded.raw.session?.messages ?? []} />
    </div>
  );
}
