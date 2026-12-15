import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePageRole } from "@/lib/auth/rbac";
import { getTrainingState } from "@/lib/services/training";
import { listActiveScenarios } from "@/lib/services/scenarios";
import { businessRules } from "@/lib/domain/config";
import { getDomain } from "@/lib/training/domains";
import { publicQuestions } from "@/lib/training/quiz";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader, StatusPill } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { LessonCard, QuizForm } from "@/components/domain/training";

export default async function DomainTrackPage({ params }: { params: Promise<{ track: string }> }) {
  const { track: key } = await params;
  const user = await requirePageRole("FRESHER");
  const track = getDomain(key);
  if (!track) notFound();
  const t = await getTrainingState(user.id);
  if (!t.securityPassed) redirect("/fresher/training/security");
  const mine = t.domain === track.key;
  const scenarios = (await listActiveScenarios()).filter((s) => track.scenarioSlugs.includes(s.slug));
  const done = mine ? t.domainLessonsDone : [];
  const remaining = track.lessons.length - done.length;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title={`${track.name} track`}
        description={track.overview}
        actions={
          mine ? (
            <StatusPill
              ok={t.domainQuizPassed && remaining === 0}
              okLabel="Track complete"
              noLabel={`${done.length}/${track.lessons.length} lessons`}
            />
          ) : undefined
        }
      />
      {!mine && (
        <Alert tone="info" title="Preview">
          This isn&apos;t your current track. You can read it; to record progress, choose it on the{" "}
          <Link href="/fresher/training" className="font-medium underline">
            training page
          </Link>
          .
        </Alert>
      )}

      {track.lessons.map((l, i) =>
        mine ? (
          <LessonCard key={l.key} track={track.key} lesson={l} index={i} done={done.includes(l.key)} />
        ) : (
          <Card key={l.key}>
            <CardHeader className="pb-2">
              <CardTitle>
                {i + 1}. {l.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm leading-relaxed">
              {l.body.map((p) => (
                <p key={p.slice(0, 40)}>{p}</p>
              ))}
            </CardContent>
          </Card>
        ),
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Glossary</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="flex flex-col gap-2 text-sm">
              {track.glossary.map((g) => (
                <div key={g.term}>
                  <dt className="font-medium">{g.term}</dt>
                  <dd className="text-ink-muted">{g.meaning}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Questions to ask the client</CardTitle>
            <CardDescription>Good engineers in this domain ask these early.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc pl-5 text-sm">
              {track.clientQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Practise in the simulator</CardTitle>
          <CardDescription>
            Scenarios set in this domain. The simulator marks them as &ldquo;Your domain&rdquo;.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {scenarios.length === 0 ? (
            <p className="text-sm text-ink-muted">No active scenarios for this domain yet.</p>
          ) : (
            scenarios.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
                <Badge>{s.module}</Badge>
                <span>{s.title}</span>
              </div>
            ))
          )}
          <Link
            href="/fresher/simulator"
            className={buttonVariants({ size: "sm", variant: "secondary" }) + " mt-2 self-start"}
          >
            Open the simulator
          </Link>
        </CardContent>
      </Card>

      {mine && (
        <Card id="quiz">
          <CardHeader>
            <CardTitle>{track.name} knowledge check</CardTitle>
            <CardDescription>
              {track.quiz.length} questions, pass mark {businessRules.training.domainQuizPassMark}%.
              {t.domainAttempts > 0 && ` Attempts so far: ${t.domainAttempts}, best ${t.domainBest}%.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {t.domainQuizPassed ? (
              <Alert tone="good" title="Knowledge check passed">
                {remaining === 0 ? (
                  <>
                    Your {track.name} track is complete.{" "}
                    <Link href="/fresher/viva" className="font-medium underline">
                      Next: the Stage A viva
                    </Link>
                    .
                  </>
                ) : (
                  "Finish the remaining lessons to complete the track."
                )}
              </Alert>
            ) : (
              <QuizForm
                track={track.key}
                questions={publicQuestions(track.quiz)}
                locked={remaining > 0}
                lockedReason={`Mark the remaining ${remaining} lesson${remaining === 1 ? "" : "s"} as done to unlock the knowledge check.`}
                passMark={businessRules.training.domainQuizPassMark}
                lessonTitles={Object.fromEntries(track.lessons.map((l) => [l.key, l.title]))}
              />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
