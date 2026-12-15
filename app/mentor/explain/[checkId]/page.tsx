import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canAccessFresher, requirePageRole } from "@/lib/auth/rbac";
import type { ExplainQuestion } from "@/lib/ai/judges/explain";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, StatusPill } from "@/components/ui/feedback";
import { ResolveExplainForm } from "./resolve-form";

export default async function MentorExplain({ params }: { params: Promise<{ checkId: string }> }) {
  const { checkId } = await params;
  const user = await requirePageRole("MENTOR", "ADMIN");
  const check = await prisma.explainCheck.findUnique({
    where: { id: checkId },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!check || !(await canAccessFresher(user, check.userId))) notFound();
  const qs = check.questions as unknown as ExplainQuestion[];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title={`Explain-it check · ${check.user.name}`}
        description={
          <span className="inline-flex items-center gap-2">
            <StatusPill
              ok={check.status === "PASSED"}
              okLabel="Passed"
              noLabel={check.status === "FLAGGED" ? "Flagged" : "Pending"}
            />
            <Link className="underline" href={`/mentor/freshers/${check.user.id}`}>
              Profile
            </Link>
          </span>
        }
      />
      {qs.map((q) => (
        <Card key={q.id}>
          <CardHeader className="pb-2">
            <CardDescription>{q.focus}</CardDescription>
            <CardTitle className="leading-snug">{q.question}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <p className="whitespace-pre-wrap rounded-md bg-canvas p-2">
              {q.answer ?? <span className="text-ink-muted">Not answered yet</span>}
            </p>
            {q.verdict && (
              <p className="flex items-center gap-2">
                <StatusPill ok={q.verdict === "understood"} okLabel="Understood" noLabel={q.verdict} />{" "}
                <span className="text-ink-muted">{q.reason}</span>
              </p>
            )}
          </CardContent>
        </Card>
      ))}
      {check.status === "FLAGGED" && (
        <Card>
          <CardHeader>
            <CardTitle>Resolve after talking it through</CardTitle>
            <CardDescription>
              Ask the fresher to explain face to face, then record the outcome.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ResolveExplainForm checkId={check.id} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
