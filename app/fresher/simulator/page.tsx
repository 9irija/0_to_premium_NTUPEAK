import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { SIM_MODULE_LABELS, SIM_MODULES } from "@/lib/domain/config";
import { listActiveScenarios } from "@/lib/services/scenarios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, EmptyState, GradeBadge, PageHeader } from "@/components/ui/feedback";
import { StartButton } from "./start-button";
import { fmtDate } from "@/lib/utils";
import { getTrainingState } from "@/lib/services/training";
import { getDomain } from "@/lib/training/domains";

export default async function SimulatorPage() {
  const user = await requirePageRole("FRESHER");
  const [scenarios, sessions, training] = await Promise.all([
    listActiveScenarios(),
    prisma.simSession.findMany({
      where: { userId: user.id },
      orderBy: { startedAt: "desc" },
      include: {
        scenario: { select: { title: true, module: true } },
        judgements: { select: { grade: true, overallScore: true } },
      },
    }),
    getTrainingState(user.id),
  ]);
  const active = sessions.filter((s) => s.status === "ACTIVE");
  const myTrack = getDomain(training.domain);
  const mySlugs = new Set(myTrack?.scenarioSlugs ?? []);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Flight Simulator"
        description="Practise real client situations safely. Clients are AI agents with hidden requirements; a PM and a senior reviewer join in. Sessions are judged on evidence from your transcript."
      />
      {!training.securityPassed && (
        <Alert tone="warn" title="Security induction required">
          Complete the corporate security induction before starting a simulator session.{" "}
          <Link href="/fresher/training/security" className="font-medium underline">
            Start it now
          </Link>
          .
        </Alert>
      )}
      {active.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Resume a session</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {active.map((s) => (
              <Link
                key={s.id}
                href={`/fresher/simulator/${s.id}`}
                className="rounded-lg border border-line p-3 text-sm hover:bg-canvas"
              >
                <span className="font-medium">
                  {s.scenario.module} · {s.scenario.title}
                </span>{" "}
                <span className="text-ink-muted">started {fmtDate(s.startedAt)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
      {scenarios.length === 0 && (
        <EmptyState title="No scenarios available">Ask an admin to activate scenarios.</EmptyState>
      )}
      {SIM_MODULES.map((m) => (
        <section key={m} aria-labelledby={`mod-${m}`}>
          <h2 id={`mod-${m}`} className="mb-3 text-lg font-semibold">
            {SIM_MODULE_LABELS[m]}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {scenarios
              .filter((s) => s.module === m)
              .map((s) => {
                const past = sessions.filter((x) => x.scenario.title === s.title && x.status === "JUDGED");
                // Sessions are newest first: show the latest result, and the best only if different.
                const latest = past.find((p) => p.judgements[0])?.judgements[0];
                const best = past
                  .flatMap((p) => p.judgements)
                  .sort((a, b) => b.overallScore - a.overallScore)[0];
                return (
                  <Card key={s.id} className="flex flex-col">
                    <CardHeader>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge>{s.module}</Badge>
                        <Badge variant="neutral">{s.industry}</Badge>
                        <Badge variant="neutral">v{s.version}</Badge>
                        {mySlugs.has(s.slug) && <Badge variant="good">Your domain · {myTrack!.name}</Badge>}
                      </div>
                      <CardTitle className="mt-1">{s.title}</CardTitle>
                      <CardDescription>{s.scenario.summary}</CardDescription>
                    </CardHeader>
                    <CardContent className="mt-auto flex items-center justify-between gap-3">
                      <p className="text-xs text-ink-muted">
                        Client: {s.scenario.persona.name}, {s.scenario.persona.company} ·{" "}
                        {s.scenario.durationMinutes} simulated min
                        {latest && (
                          <>
                            {" "}
                            · latest <GradeBadge grade={latest.grade} /> ({latest.overallScore})
                            {best && best !== latest && best.overallScore > latest.overallScore && (
                              <>
                                {" "}
                                · best <GradeBadge grade={best.grade} />
                              </>
                            )}
                          </>
                        )}
                      </p>
                      <StartButton scenarioId={s.id} slug={s.slug} />
                    </CardContent>
                  </Card>
                );
              })}
          </div>
        </section>
      ))}
      {sessions.some((s) => s.status === "JUDGED") && (
        <Card>
          <CardHeader>
            <CardTitle>Past sessions</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5">
            {sessions
              .filter((s) => s.status === "JUDGED")
              .map((s) => (
                <Link
                  key={s.id}
                  href={`/fresher/simulator/${s.id}/debrief`}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-canvas"
                >
                  <span>
                    {s.scenario.module} · {s.scenario.title}{" "}
                    <span className="text-ink-muted">· {fmtDate(s.startedAt)}</span>
                  </span>
                  {s.judgements[0] && (
                    <span className="flex items-center gap-2 text-xs text-ink-muted tabular-nums">
                      {s.judgements[0].overallScore}
                      <GradeBadge grade={s.judgements[0].grade} />
                    </span>
                  )}
                </Link>
              ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
