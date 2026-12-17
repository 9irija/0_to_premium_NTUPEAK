import Link from "next/link";
import { requirePageRole } from "@/lib/auth/rbac";
import { STAGE_LABELS, type StageId } from "@/lib/domain/config";
import { mentorOverview, reviewHref, REVIEW_LABEL } from "@/lib/services/mentor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, GradeBadge, PageHeader, Stat, StatusPill } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDate } from "@/lib/utils";

export default async function MentorDashboard() {
  const user = await requirePageRole("MENTOR", "ADMIN");
  const { rows, reviews } = await mentorOverview(user);
  const atRisk = rows.filter((r) => r.alerts.length > 0);
  const ready = rows.filter((r) => r.readiness.allMet && r.readiness.next);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={user.role === "ADMIN" ? "Mentor view (all freshers)" : `Mentor dashboard · ${user.name}`}
        description="Your freshers, what needs your review, and who needs help."
      />
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Assigned freshers" value={rows.length} />
        <Stat
          label="Pending reviews"
          value={reviews.length}
          sub="Evidence packs, judge disagreements, explain-it flags"
        />
        <Stat label="At-risk alerts" value={atRisk.length} sub="Two consecutive C grades or stalled" />
        <Stat label="Ready for approval" value={ready.length} sub="All rules met" />
      </div>
      <Card data-testid="mentor-examples">
        <CardHeader>
          <CardTitle>Calibrate your reviews</CardTitle>
          <CardDescription>
            Two freshers worked on the same B1 brief and got very different results. Read the transcripts and
            the judges&apos; quoted evidence before you review your own freshers.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-line p-3 text-sm">
            <p className="flex items-center justify-between gap-2 font-semibold">
              Linh{" "}
              <span className="rounded-full bg-good-bg px-2 py-0.5 text-xs font-medium text-good">
                B1 · A+
              </span>
            </p>
            <p className="mt-1 text-ink-muted">
              Clarifies before building, finds the hidden access requirement, reviews the AI code and
              escalates before anything risky.
            </p>
            <Link className="mt-2 inline-block text-brand-600 underline" href="/mentor/demo-linh">
              Open Linh&apos;s profile
            </Link>
          </div>
          <div className="rounded-lg border border-line p-3 text-sm">
            <p className="flex items-center justify-between gap-2 font-semibold">
              Tuan{" "}
              <span className="rounded-full bg-bad-bg px-2 py-0.5 text-xs font-medium text-bad">B1 · D</span>
            </p>
            <p className="mt-1 text-ink-muted">
              Builds on guesses instead of asking, pastes customer data into a public AI tool, trusts the AI
              code because &ldquo;it compiled&rdquo;, deploys without a reviewer and blames the AI when it
              breaks.
            </p>
            <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              <Link className="text-brand-600 underline" href="/mentor/demo-tuan" data-testid="example-tuan">
                Open Tuan&apos;s B1 session
              </Link>
              <Link className="text-brand-600 underline" href="/mentor/demo-tuan?view=profile">
                Tuan&apos;s profile
              </Link>
            </span>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pending reviews</CardTitle>
            <CardDescription>
              <Link className="underline" href="/mentor/reviews">
                See all
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reviews.length === 0 ? (
              <EmptyState title="Nothing to review" />
            ) : (
              <ul className="flex flex-col gap-2">
                {reviews.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <Link
                      href={reviewHref(r)}
                      className="flex items-start justify-between gap-2 rounded-lg border border-line p-2.5 text-sm hover:bg-canvas"
                    >
                      <span>
                        <span className="font-medium">{r.fresher.name}</span>: {r.summary}
                      </span>
                      <Badge variant={r.type === "EVIDENCE_PACK" ? "default" : "warn"}>
                        {REVIEW_LABEL[r.type]}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>At-risk alerts</CardTitle>
              <CardDescription>Flags to offer support. The app never terminates anyone.</CardDescription>
            </CardHeader>
            <CardContent>
              {atRisk.length === 0 ? (
                <p className="text-sm text-ink-muted">No alerts.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {atRisk.map((r) =>
                    r.alerts.map((a) => (
                      <li
                        key={r.f.id + a.kind}
                        className="flex items-start gap-2 rounded-lg border border-warn/30 bg-warn-bg p-2.5"
                      >
                        <span aria-hidden>⚠</span>
                        <span>
                          <Link className="font-medium underline" href={`/mentor/freshers/${r.f.id}`}>
                            {r.f.name}
                          </Link>
                          : {a.message}
                        </span>
                      </li>
                    )),
                  )}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Ready for stage approval</CardTitle>
            </CardHeader>
            <CardContent>
              {ready.length === 0 ? (
                <p className="text-sm text-ink-muted">Nobody is waiting for approval.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {ready.map((r) => (
                    <li key={r.f.id}>
                      <Link
                        className="flex justify-between rounded-lg border border-good/30 bg-good-bg p-2.5 hover:opacity-90"
                        href={`/mentor/freshers/${r.f.id}`}
                      >
                        <span className="font-medium">{r.f.name}</span>
                        <span>
                          {r.readiness.stage} → {r.readiness.next?.replace("_", " ")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Freshers</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <EmptyState title="No freshers assigned yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Batch</Th>
                  {user.role === "ADMIN" && <Th>Mentor</Th>}
                  <Th>Stage</Th>
                  <Th>Since</Th>
                  <Th>Last grade</Th>
                  <Th>Days to accepted work</Th>
                  <Th>Next gate</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ f, readiness: r, lastGrade, alerts }) => (
                  <tr key={f.id}>
                    <Td>
                      <Link
                        className="font-medium text-brand-600 underline"
                        href={`/mentor/freshers/${f.id}`}
                      >
                        {f.name}
                      </Link>
                      {alerts.length > 0 && (
                        <Badge variant="warn" className="ml-2">
                          ⚠ at risk
                        </Badge>
                      )}
                    </Td>
                    <Td>{f.batch?.name ?? "–"}</Td>
                    {user.role === "ADMIN" && <Td>{f.mentor?.name ?? "–"}</Td>}
                    <Td>{STAGE_LABELS[f.stage as StageId]}</Td>
                    <Td className="whitespace-nowrap">{fmtDate(f.stageEnteredAt)}</Td>
                    <Td>{lastGrade ? <GradeBadge grade={lastGrade} /> : "–"}</Td>
                    <Td className="tabular-nums">{f.tfadDays ?? "–"}</Td>
                    <Td>
                      {r.next ? (
                        <StatusPill
                          ok={r.allMet}
                          okLabel="Ready"
                          noLabel={`${r.criteria.filter((c) => c.met).length}/${r.criteria.length}`}
                        />
                      ) : (
                        "Done"
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
