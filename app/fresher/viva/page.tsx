import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { businessRules } from "@/lib/domain/config";
import { toMarks } from "@/lib/domain/grading";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, GradeBadge, PageHeader, StatusPill } from "@/components/ui/feedback";
import { StartVivaButton } from "./start-viva";
import { fmtDate } from "@/lib/utils";
import { isSecurityPassed } from "@/lib/services/training";

export default async function VivaPage() {
  const user = await requirePageRole("FRESHER");
  const vivas = await prisma.vivaSession.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: "desc" },
    include: { judgements: { select: { overallScore: true, grade: true, passed: true } } },
  });
  const active = vivas.find((v) => v.status === "ACTIVE");
  const securityOk = await isSecurityPassed(user.id);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title="Stage A · AI viva"
        description="An adaptive examiner asks fresh questions generated from the course material (retrieved with pgvector) and follows up when an answer is weak. It replaces skippable multiple-choice quizzes and cannot be skipped."
      />
      <Card>
        <CardHeader>
          <CardTitle>{active ? "Continue your viva" : "Start a viva"}</CardTitle>
          <CardDescription>
            Topics: {businessRules.viva.topics.join(", ")}. Pass: grade B or better, i.e. at least{" "}
            {businessRules.vivaPass.minOverall}% ({toMarks(businessRules.vivaPass.minOverall)} of{" "}
            {businessRules.rubricTotalMarks} marks) with no topic rated Underprepared.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {active ? (
            <Link className="text-brand-600 underline" href={`/fresher/viva/${active.id}`}>
              Resume
            </Link>
          ) : securityOk ? (
            <StartVivaButton />
          ) : (
            <p className="text-sm">
              Complete the{" "}
              <Link className="text-brand-600 underline" href="/fresher/training/security">
                corporate security induction
              </Link>{" "}
              first. It unlocks the viva.
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Attempts</CardTitle>
        </CardHeader>
        <CardContent>
          {vivas.length === 0 ? (
            <EmptyState title="No attempts yet" />
          ) : (
            <ul className="flex flex-col gap-2">
              {vivas.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between rounded-lg border border-line p-2.5 text-sm"
                >
                  <Link href={`/fresher/viva/${v.id}`} className="text-brand-600 underline">
                    {fmtDate(v.startedAt)} · {v.status === "ACTIVE" ? "in progress" : "completed"}
                  </Link>
                  {v.judgements[0] && (
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{v.judgements[0].overallScore}</span>
                      <GradeBadge grade={v.judgements[0].grade} />
                      <StatusPill ok={v.judgements[0].passed} okLabel="Passed" noLabel="Not passed" />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
