import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { FEEDBACK_MODULES, STAGES, type StageId } from "@/lib/domain/config";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { FeedbackForm } from "./feedback-form";
import { AskAlumni } from "@/components/domain/ask-alumni";

const STAGE_OF: Record<string, number> = { A: 0, B1: 1, B2: 1, B3: 1, C1: 2, C2: 3, C3: 4 };

export default async function FeedbackPage() {
  const user = await requirePageRole("FRESHER");
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: { feedback: true } });
  const idx = STAGES.indexOf(me.stage as StageId);
  const modules = FEEDBACK_MODULES.filter((m) => idx > STAGE_OF[m]!);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Alumni feedback loop"
        description="Rate the modules you've finished and leave a tip for the next batch. Ask previous batches anything: answers come from their tips, with citations."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rate your finished modules</CardTitle>
            <CardDescription>
              {modules.length
                ? "Your ratings help admins improve the programme."
                : "Finish a stage to rate its modules."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {modules.map((m) => {
              const existing = me.feedback.find((f) => f.module === m);
              return (
                <FeedbackForm
                  key={m}
                  module={m}
                  usefulness={existing?.usefulness ?? null}
                  tip={existing?.tip ?? ""}
                />
              );
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Ask previous batches</CardTitle>
            <CardDescription>
              Answers use retrieval over previous batches&apos; tips (pgvector) and cite them.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AskAlumni />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
