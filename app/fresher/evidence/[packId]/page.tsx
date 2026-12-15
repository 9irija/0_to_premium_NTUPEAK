import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import type { PackFlag } from "@/lib/domain/evidence-pack";
import { PageHeader, Alert } from "@/components/ui/feedback";
import { PackStatusBadge } from "@/components/domain/pack-status";
import { EvidenceEditor } from "@/components/domain/evidence-editor";

export default async function EvidencePage({ params }: { params: Promise<{ packId: string }> }) {
  const { packId } = await params;
  const user = await requirePageRole("FRESHER");
  const pack = await prisma.evidencePack.findUnique({
    where: { id: packId },
    include: { explainChecks: { select: { id: true, status: true } } },
  });
  if (!pack || pack.userId !== user.id) notFound();
  const editable = pack.status === "DRAFT" || pack.status === "CHANGES_REQUESTED";
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={pack.title}
        description={
          <span className="inline-flex items-center gap-2">
            <PackStatusBadge status={pack.status} />{" "}
            {pack.sessionId && (
              <Link
                className="text-brand-600 underline"
                href={`/fresher/simulator/${pack.sessionId}/debrief`}
              >
                View debrief
              </Link>
            )}
          </span>
        }
        actions={
          <>
            <a
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm hover:bg-canvas"
              href={`/api/evidence/${pack.id}/export?format=pdf`}
            >
              Export PDF
            </a>
            <a
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm hover:bg-canvas"
              href={`/api/evidence/${pack.id}/export?format=md`}
            >
              Export Markdown
            </a>
          </>
        }
      />
      {pack.status === "CHANGES_REQUESTED" && pack.mentorComment && (
        <Alert tone="warn" title="Your mentor requested changes">
          {pack.mentorComment}
        </Alert>
      )}
      {pack.status === "APPROVED" && pack.mentorComment && (
        <Alert tone="good" title="Approved by your mentor">
          {pack.mentorComment}
        </Alert>
      )}
      {pack.explainChecks.map((c) => (
        <Alert
          key={c.id}
          tone={c.status === "PASSED" ? "good" : c.status === "FLAGGED" ? "warn" : "info"}
          title={`Explain-it check: ${c.status.toLowerCase()}`}
        >
          <Link className="underline" href={`/fresher/explain/${c.id}`}>
            {c.status === "PENDING" ? "Answer the questions" : "View answers"}
          </Link>
        </Alert>
      ))}
      <EvidenceEditor
        packId={pack.id}
        editable={editable}
        initial={{
          understanding: pack.understanding,
          clarifications: pack.clarifications,
          aiGenerated: pack.aiGenerated,
          verification: pack.verification,
          changes: pack.changes,
          risks: pack.risks,
        }}
        flags={(pack.aiFlags as unknown as PackFlag[]) ?? []}
        aiLog={(pack.aiLog as { source: string; prompt: string; output: string }[]) ?? []}
      />
    </div>
  );
}
