import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { STAGE_LABELS, type StageId } from "@/lib/domain/config";
import { readiness, customerReadyCriteria, alertsFor } from "@/lib/domain/gates";
import { getFresherSnapshot } from "@/lib/services/snapshot";
import { competencyAverages, fresherTodos } from "@/lib/services/views";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, GradeBadge, PageHeader, Stat, StatusPill } from "@/components/ui/feedback";
import { Table, Td, Th } from "@/components/ui/table";
import { CompetencyRadar } from "@/components/charts/competency-radar";
import { ChecklistView, StageTrack } from "@/components/domain/readiness";
import { buttonVariants } from "@/components/ui/button";
import { fmtDate } from "@/lib/utils";
import { workingDaysBetween } from "@/lib/domain/tfad";

export default async function FresherDashboard() {
  const user = await requirePageRole("FRESHER");
  const me = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    include: { mentor: true, batch: true },
  });
  const snap = await getFresherSnapshot(user.id);
  const r = readiness(snap);
  const cr = customerReadyCriteria(snap);
  const judgements = await prisma.judgement.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { session: { include: { scenario: { select: { title: true } } } } },
  });
  const radar = competencyAverages(judgements);
  const todos = await fresherTodos(user.id, me.stage as StageId);
  const alerts = alertsFor(snap);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Hi ${me.name}`}
        description={
          <>
            {STAGE_LABELS[me.stage as StageId]} · {me.batch?.name ?? "No batch"} · Mentor:{" "}
            {me.mentor?.name ?? "unassigned"}
          </>
        }
        actions={
          <Link href="/fresher/simulator" className={buttonVariants()}>
            Open the AI Simulator
          </Link>
        }
      />
      <StageTrack stage={me.stage as StageId} />
      {alerts.map((a) => (
        <Alert key={a.kind} tone="warn" title="Your mentor has been notified">
          {a.message}. This is a prompt to get support, not a penalty.
        </Alert>
      ))}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Current stage"
          value={me.stage.replace("_", " ")}
          sub={`Since ${fmtDate(me.stageEnteredAt)}`}
        />
        <Stat
          label="Time at FPT"
          value={
            me.startDate
              ? `${workingDaysBetween(me.startDate, new Date())} working days`
              : "Start date not set"
          }
          sub={
            me.tfadDays !== null
              ? `First client-accepted work after ${me.tfadDays} working days`
              : "No client-accepted work yet"
          }
        />
        <Stat
          label="Simulator sessions"
          value={judgements.filter((j) => j.module.startsWith("B")).length}
          sub={`${judgements.filter((j) => j.module.startsWith("B") && j.passed).length} passed`}
        />
        <Stat
          label="Customer-ready criteria"
          value={`${cr.filter((c) => c.met).length} / ${cr.length}`}
          sub="See Readiness"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rubric radar</CardTitle>
            <CardDescription>Average of your latest judged B1, B2 and B3 sessions.</CardDescription>
          </CardHeader>
          <CardContent>
            {radar.length ? (
              <CompetencyRadar data={radar} />
            ) : (
              <EmptyState title="No simulator results yet">
                Complete a simulator session to see your competency profile.
              </EmptyState>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Next: {r.next ? STAGE_LABELS[r.next] : "You are customer-ready"}</CardTitle>
            <CardDescription>
              Rules plus mentor approval. Status updates live.{" "}
              <Link className="underline" href="/fresher/readiness">
                Full detail on the Readiness page
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {r.criteria.length ? (
              <ChecklistView criteria={r.criteria} />
            ) : (
              <p className="text-sm">All stages complete.</p>
            )}
            {r.allMet && r.next && (
              <Alert tone="good" className="mt-3">
                All criteria met: waiting for your mentor&apos;s approval.
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Simulator and viva history</CardTitle>
          </CardHeader>
          <CardContent>
            {judgements.length === 0 ? (
              <EmptyState title="Nothing judged yet" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Module</Th>
                    <Th>Task</Th>
                    <Th>Score</Th>
                    <Th>Grade</Th>
                    <Th>Pass</Th>
                    <Th>
                      <span className="sr-only">Open</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {judgements.map((j) => (
                    <tr key={j.id}>
                      <Td>{fmtDate(j.createdAt)}</Td>
                      <Td>{j.module === "A" ? "A · Viva" : j.module}</Td>
                      <Td>{j.session?.scenario.title ?? "Stage A AI viva"}</Td>
                      <Td className="tabular-nums">{j.overallScore}</Td>
                      <Td>
                        <GradeBadge grade={j.grade} />
                      </Td>
                      <Td>
                        <StatusPill ok={j.passed} okLabel="Passed" noLabel="Not passed" />
                      </Td>
                      <Td>
                        {j.sessionId ? (
                          <Link
                            className="text-brand-600 underline"
                            href={`/fresher/simulator/${j.sessionId}/debrief`}
                          >
                            Debrief
                          </Link>
                        ) : j.vivaId ? (
                          <Link className="text-brand-600 underline" href={`/fresher/viva/${j.vivaId}`}>
                            Review
                          </Link>
                        ) : null}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Feedback to-dos</CardTitle>
          </CardHeader>
          <CardContent>
            {todos.length === 0 ? (
              <p className="text-sm text-ink-muted">You&apos;re all caught up.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {todos.map((t) => (
                  <li key={t.href + t.label}>
                    <Link
                      href={t.href}
                      className="block rounded-lg border border-line p-2.5 text-sm hover:bg-canvas"
                    >
                      {t.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
