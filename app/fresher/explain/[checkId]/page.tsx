import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import type { ExplainQuestion } from "@/lib/ai/judges/explain";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ExplainForm } from "./explain-form";

export default async function ExplainPage({ params }: { params: Promise<{ checkId: string }> }) {
  const { checkId } = await params;
  const user = await requirePageRole("FRESHER");
  const check = await prisma.explainCheck.findUnique({
    where: { id: checkId },
    include: { evidencePack: { select: { title: true } } },
  });
  if (!check || check.userId !== user.id) notFound();
  const questions = (check.questions as unknown as ExplainQuestion[]).map((q) => ({
    id: q.id,
    focus: q.focus,
    question: q.question,
    answer: q.answer ?? null,
    verdict: q.verdict ?? null,
    reason: q.reason ?? null,
  }));
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title="Explain-it check"
        description={`For: ${check.evidencePack?.title ?? "AI-assisted submission"}. Explain each line or decision in your own words. Answers copied from the AI output, or too short to show understanding, are flagged for your mentor.`}
      />
      {check.status === "PASSED" && (
        <Alert tone="good" title="Passed">
          You explained your AI-assisted work in your own words.
        </Alert>
      )}
      {check.status === "FLAGGED" && (
        <Alert tone="warn" title="Flagged for your mentor">
          Some answers looked pasted or did not show understanding. Your mentor will talk it through with you.
        </Alert>
      )}
      <ExplainForm checkId={check.id} questions={questions} />
    </div>
  );
}
