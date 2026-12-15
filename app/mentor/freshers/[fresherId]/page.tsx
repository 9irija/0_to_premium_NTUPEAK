import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canAccessFresher, requirePageRole } from "@/lib/auth/rbac";
import { readiness } from "@/lib/domain/gates";
import { getFresherSnapshot } from "@/lib/services/snapshot";
import { competencyAverages } from "@/lib/services/views";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GradeBadge, PageHeader, StatusPill } from "@/components/ui/feedback";
import { Table, Td, Th } from "@/components/ui/table";
import { ReadinessPanel } from "@/components/domain/readiness-panel";
import { StageCTable } from "@/components/domain/stage-c-table";
import { CompetencyRadar } from "@/components/charts/competency-radar";
import { PackStatusBadge } from "@/components/domain/pack-status";
import { ApproveForm, TaskForm } from "./mentor-forms";
import { fmtDate } from "@/lib/utils";

export default async function FresherProfile({ params }: { params: Promise<{ fresherId: string }> }) {
  const { fresherId } = await params;
  const user = await requirePageRole("MENTOR", "ADMIN");
  const f = await prisma.user.findUnique({
    where: { id: fresherId },
    include: { batch: true, mentor: true },
  });
  if (!f || f.role !== "FRESHER" || !(await canAccessFresher(user, fresherId))) notFound();
  const [snap, judgements, packs, checks, tasks] = await Promise.all([
    getFresherSnapshot(fresherId),
    prisma.judgement.findMany({
      where: { userId: fresherId },
      orderBy: { createdAt: "desc" },
      include: { session: { include: { scenario: { select: { title: true } } } } },
    }),
    prisma.evidencePack.findMany({ where: { userId: fresherId }, orderBy: { createdAt: "desc" } }),
    prisma.explainCheck.findMany({ where: { userId: fresherId }, orderBy: { createdAt: "desc" } }),
    prisma.stageCTask.findMany({ where: { userId: fresherId } }),
  ]);
  const r = readiness(snap);
  const radar = competencyAverages(judgements);
  const taskJson = Object.fromEntries(
    tasks.map((t) => [
      t.id,
      {
        ...t,
        startDate: t.startDate.toISOString().slice(0, 10),
        deliveredDate: t.deliveredDate?.toISOString().slice(0, 10) ?? "",
      },
    ]),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={f.name}
        description={`${f.email} · ${f.batch?.name ?? "No batch"} · mentor ${f.mentor?.name ?? "–"} · started ${fmtDate(f.startDate)}`}
      />
      <Card>
        <CardHeader>
          <CardTitle>Stage A training</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div className="flex items-center gap-2">
            Security induction
            <StatusPill
              ok={Boolean(snap.training?.securityPassed)}
              okLabel={`Passed · ${snap.training?.securityScore ?? "–"}%`}
              noLabel="Not passed"
            />
          </div>
          <div className="flex items-center gap-2">
            Domain track
            {snap.training?.domain ? (
              <StatusPill
                ok={
                  snap.training.domainQuizPassed &&
                  snap.training.domainLessonsDone >= snap.training.domainLessonsTotal
                }
                okLabel={`${snap.training.domainName} · complete`}
                noLabel={`${snap.training.domainName} · ${snap.training.domainLessonsDone}/${snap.training.domainLessonsTotal} lessons`}
              />
            ) : (
              <StatusPill ok={false} noLabel="Not chosen" />
            )}
          </div>
        </CardContent>
      </Card>
      <ReadinessPanel
        userId={fresherId}
        approvalSlot={
          r.next ? <ApproveForm fresherId={fresherId} allMet={r.allMet} next={r.next} /> : undefined
        }
      />
      <StageCTable userId={fresherId} viewer="MENTOR" />
      <Card>
        <CardHeader>
          <CardTitle>Log or edit a Stage C task</CardTitle>
        </CardHeader>
        <CardContent>
          <TaskForm fresherId={fresherId} tasks={taskJson} />
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rubric radar (latest B1–B3)</CardTitle>
          </CardHeader>
          <CardContent>
            {radar.length ? (
              <CompetencyRadar data={radar} />
            ) : (
              <p className="text-sm text-ink-muted">No simulator results yet.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Judgements</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Module</Th>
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
                    <Td className="whitespace-nowrap">{fmtDate(j.createdAt)}</Td>
                    <Td>
                      {j.module}
                      {j.session ? ` · ${j.session.scenario.title}` : " · Viva"}
                    </Td>
                    <Td className="tabular-nums">
                      {j.overallScore}
                      {j.overridden ? "*" : ""}
                    </Td>
                    <Td>
                      <GradeBadge grade={j.grade} />
                    </Td>
                    <Td>
                      <StatusPill ok={j.passed} okLabel="Pass" noLabel="No" />
                    </Td>
                    <Td>
                      <Link className="text-brand-600 underline" href={`/mentor/judgements/${j.id}`}>
                        Review
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Evidence packs</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm">
              {packs.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <Link className="text-brand-600 underline" href={`/mentor/evidence/${p.id}`}>
                    {p.title}
                  </Link>
                  <PackStatusBadge status={p.status} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Explain-it checks</CardTitle>
          </CardHeader>
          <CardContent>
            {checks.length === 0 ? (
              <p className="text-sm text-ink-muted">None yet.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {checks.map((c) => (
                  <li key={c.id} className="flex items-center justify-between">
                    <Link className="text-brand-600 underline" href={`/mentor/explain/${c.id}`}>
                      {fmtDate(c.createdAt)}
                    </Link>
                    <StatusPill
                      ok={c.status === "PASSED"}
                      okLabel="Passed"
                      noLabel={c.status === "FLAGGED" ? "Flagged" : "Pending"}
                    />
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
