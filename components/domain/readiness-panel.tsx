import { prisma } from "@/lib/db";
import { businessRules, STAGE_LABELS, type StageId } from "@/lib/domain/config";
import { customerReadyCriteria, readiness } from "@/lib/domain/gates";
import { getFresherSnapshot } from "@/lib/services/snapshot";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Stat } from "@/components/ui/feedback";
import { ChecklistView, StageTrack } from "./readiness";
import { fmtDate } from "@/lib/utils";
import { workingDaysBetween } from "@/lib/domain/tfad";

/** Readiness gate, customer-ready definition and working days to first accepted client work for one fresher (shared by fresher and mentor views). */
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
      <Card data-testid="stage-explainer">
        <CardHeader>
          <CardTitle>What each stage checks</CardTitle>
          <CardDescription>
            Both Stage A and Stage B are marked out of 240 (6 sections × 40 marks), and grade B or better
            passes. They test different things.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm md:grid-cols-3">
          <div className="flex flex-col gap-1">
            <p className="font-medium">Stage A · Viva (what you know)</p>
            <p className="text-ink-muted">
              A spoken or typed oral exam on the course material. An AI examiner asks one question per topic
              (company policy, core concepts, AI literacy, soft skills, security awareness, professional
              ownership) and asks a follow-up if an answer is weak. It checks that you <em>understand</em> the
              rules and ideas.
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-medium">Stage B · AI Simulator (what you do)</p>
            <p className="text-ink-muted">
              A practice client project with an AI client, an AI coding assistant and a senior. Nobody asks
              you questions: you have to find hidden requirements, push back on scope changes, catch bugs in
              AI-written code, avoid risky actions and escalate. It checks that you can <em>apply</em> what
              you learned, under time pressure, safely.
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-medium">Stage C · Real client work</p>
            <p className="text-ink-muted">
              Real tasks on a live project: first shadowing, then co-leading, then leading, with mentor
              reviews. This is where the working-day count below stops.
            </p>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Current stage"
          value={STAGE_LABELS[u.stage as StageId]}
          sub={`Since ${fmtDate(u.stageEnteredAt)}`}
        />
        <Stat
          label="Time at FPT"
          value={
            u.startDate
              ? `${workingDaysBetween(u.startDate, new Date())} working days so far`
              : "Start date not set"
          }
          sub={
            tfadTask && u.tfadDays !== null
              ? `Joined ${fmtDate(u.startDate)}. First client-accepted work after ${u.tfadDays} working days ("${tfadTask.title}", ${fmtDate(tfadTask.deliveredDate)}).`
              : `Joined ${fmtDate(u.startDate)}. No client-accepted work yet.`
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
          <CardTitle>Time at FPT before your first accepted client work</CardTitle>
          <CardDescription>
            How long after joining FPT did you deliver real work that a client accepted? This is the main
            measure of the programme.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            <li>
              <strong>Starts</strong> on your first day at the company (day 0).
            </li>
            <li>
              <strong>Counts</strong> working days only: Monday to Friday. Weekends and public holidays are
              skipped.
            </li>
            <li>
              <strong>Stops</strong> on the delivery date of your first real client task (as co-lead or lead,
              not shadowing) that the client accepted. It only counts if it needed no more than{" "}
              {businessRules.tfad.maxReviewRounds} review rounds and no major problem reached the client.
            </li>
            {tfadTask && u.tfadDays !== null && (
              <li>
                <strong>Your result:</strong> {fmtDate(u.startDate)} → {fmtDate(tfadTask.deliveredDate)} ={" "}
                {u.tfadDays} working days.
              </li>
            )}
          </ul>
          <p className="text-sm text-ink-muted">
            Lower is better, but only with the same quality. The goal is to reach accepted client work sooner,
            not to shorten training.
          </p>
          <p className="mt-2 border-t border-line pt-3 text-sm font-medium">Stage approvals</p>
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
