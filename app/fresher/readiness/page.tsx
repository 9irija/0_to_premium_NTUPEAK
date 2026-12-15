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
        description="Evidence-based readiness: live status for every rule, your TFAD and your Stage C record."
      />
      <ReadinessPanel userId={user.id} />
      <StageCTable userId={user.id} viewer="FRESHER" />
    </div>
  );
}
