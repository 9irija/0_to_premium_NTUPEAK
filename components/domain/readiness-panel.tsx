import { prisma } from "@/lib/db";
import { businessRules, STAGE_LABELS, type StageId } from "@/lib/domain/config";
import { customerReadyCriteria, readiness } from "@/lib/domain/gates";
import { getFresherSnapshot } from "@/lib/services/snapshot";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Stat } from "@/components/ui/feedback";
import { ChecklistView, StageTrack } from "./readiness";
import { fmtDate } from "@/lib/utils";

/** Readiness gate, customer-ready definition and TFAD for one fresher (shared by fresher and mentor views). */
export async function ReadinessPanel({
  userId,
  approvalSlot,
}: {
  userId: string;
  approvalSlot?: React.ReactNode;
}) {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      approvals: { include: { approvedBy: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  const snap = await getFresherSnapshot(userId);
  const r = readiness(snap);
  const cr = customerReadyCriteria(snap);
  const tfadTask = u.tfadTaskId ? await prisma.stageCTask.findUnique({ where: { id: u.tfadTaskId } }) : null;
  const crMet = cr.every((c) => c.met);
  return (
    <div className="flex flex-col gap-6">
      <StageTrack stage={u.stage as StageId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Current stage"
          value={STAGE_LABELS[u.stage as StageId]}
          sub={`Since ${fmtDate(u.stageEnteredAt)}`}
        />
        <Stat
          label="TFAD"
          value={u.tfadDays !== null ? `${u.tfadDays} working days` : "Not reached yet"}
          sub={
            tfadTask
              ? `First accepted deliverable: ${tfadTask.title} (${fmtDate(tfadTask.deliveredDate)})`
              : `Start date ${fmtDate(u.startDate)}`
          }
        />
        <Stat
          label="Customer-ready"
          value={
            u.stage === "CUSTOMER_READY"
              ? "Yes ✓"
              : crMet
                ? "Criteria met"
                : `${cr.filter((c) => c.met).length} / ${cr.length}`
          }
          sub={
            u.stage === "CUSTOMER_READY"
              ? "Approved by mentor"
              : crMet
                ? "Awaiting mentor approval"
                : "Criteria met so far"
          }
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {r.next ? `Gate: ${STAGE_LABELS[r.stage]} → ${STAGE_LABELS[r.next]}` : "All gates passed"}
            </CardTitle>
            <CardDescription>Advancement requires every rule below AND mentor approval.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {r.criteria.length ? (
              <ChecklistView criteria={r.criteria} />
            ) : (
              <p className="text-sm">Customer-ready.</p>
            )}
            {r.next &&
              (r.allMet ? (
                <Alert tone="good">
                  All rules met{approvalSlot ? "." : ": waiting for mentor approval."}
                </Alert>
              ) : (
                <Alert tone="info">Some rules are not met yet.</Alert>
              ))}
            {approvalSlot}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Customer-ready definition</CardTitle>
            <CardDescription>The Stage C exit, shown on every fresher profile.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChecklistView criteria={cr} />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>How TFAD is measured</CardTitle>
          <CardDescription>
            Working days (Mon–Fri, excluding public holidays) from the start date to the first real customer
            deliverable (co-lead or lead) that was accepted with no major issue reaching the client and no
            more than {businessRules.tfad.maxReviewRounds} review rounds. The goal is a shorter TFAD without
            lower quality, not a shorter programme.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm font-medium">Stage approvals</p>
          {u.approvals.length === 0 ? (
            <p className="text-sm text-ink-muted">None yet.</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1 text-sm">
              {u.approvals.map((a) => (
                <li key={a.id}>
                  {fmtDate(a.createdAt)}: {a.fromStage} → {a.toStage.replace("_", " ")}, approved by{" "}
                  {a.approvedBy.name}: <span className="text-ink-muted">&ldquo;{a.comment}&rdquo;</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
