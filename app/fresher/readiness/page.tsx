import { requirePageRole } from "@/lib/auth/rbac";
import { PageHeader } from "@/components/ui/feedback";
import { ReadinessPanel } from "@/components/domain/readiness-panel";
import { StageCTable } from "@/components/domain/stage-c-table";

export default async function ReadinessPage() {
  const user = await requirePageRole("FRESHER");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Readiness"
        description="The full detail behind your progress: every rule for the next stage, the customer-ready checklist, your time at FPT, and your Stage C client tasks. Your dashboard shows the summary."
      />
      <ReadinessPanel userId={user.id} />
      <StageCTable userId={user.id} viewer="FRESHER" />
    </div>
  );
}
