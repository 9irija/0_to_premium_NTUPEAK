import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import type { VivaTurn } from "@/lib/ai/judges/viva";
import type { CompetencyResult } from "@/lib/domain/grading";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, GradeBadge, LevelBadge, PageHeader, StatusPill } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { VivaAnswer } from "./viva-answer";

export default async function VivaSessionPage({ params }: { params: Promise<{ vivaId: string }> }) {
  const { vivaId } = await params;
  const user = await requirePageRole("FRESHER");
  const v = await prisma.vivaSession.findUnique({ where: { id: vivaId }, include: { judgements: true } });
  if (!v || v.userId !== user.id) notFound();
  const turns = v.turns as unknown as VivaTurn[];
  const current = v.status === "ACTIVE" ? turns[turns.length - 1] : null;
  const j = v.judgements[0];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title="AI viva"
        description={
          v.status === "ACTIVE"
            ? `Question ${turns.length}. Answer in your own words; there is no skip button.`
            : "Completed"
        }
      />
      {j && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              Result: <span className="tabular-nums">{j.overallScore}</span> <GradeBadge grade={j.grade} />{" "}
              <StatusPill ok={j.passed} okLabel="Passed" noLabel="Not passed" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2">
              {(j.competencies as unknown as CompetencyResult[]).map((c) => (
                <li key={c.competency} className="rounded-md border border-line p-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{c.name}</span>
                    <span className="flex items-center gap-2 tabular-nums">
                      {c.score}
                      <LevelBadge level={c.level} />
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">{c.rationale}</p>
                </li>
              ))}
            </ul>
            {!j.passed && (
              <Alert tone="info" className="mt-3">
                You can start a new viva from the viva page. The questions will be different.
              </Alert>
            )}
          </CardContent>
        </Card>
      )}
      <ol className="flex flex-col gap-3">
        {turns
          .filter((t) => t.answer)
          .map((t) => (
            <li key={t.id} className="rounded-xl border border-line bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral">{t.topic}</Badge>
                {t.isFollowUp && <Badge variant="warn">Follow-up</Badge>}
                <span className="ml-auto tabular-nums text-ink-muted">{t.score}/100</span>
              </div>
              <p className="mt-2 font-medium">{t.question}</p>
              <p className="mt-1 whitespace-pre-wrap text-ink-muted">{t.answer}</p>
              {t.rationale && <p className="mt-1 text-xs text-ink-muted">Examiner: {t.rationale}</p>}
            </li>
          ))}
      </ol>
      {current && (
        <VivaAnswer
          vivaId={v.id}
          topic={current.topic}
          question={current.question}
          isFollowUp={current.isFollowUp}
        />
      )}
    </div>
  );
}
