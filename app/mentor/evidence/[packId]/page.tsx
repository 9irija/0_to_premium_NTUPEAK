import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canAccessFresher, requirePageRole } from "@/lib/auth/rbac";
import { PACK_SECTIONS, type PackFlag } from "@/lib/domain/evidence-pack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { PackStatusBadge } from "@/components/domain/pack-status";
import { PackReviewForm } from "./review-form";

export default async function MentorEvidence({ params }: { params: Promise<{ packId: string }> }) {
  const { packId } = await params;
  const user = await requirePageRole("MENTOR", "ADMIN");
  const pack = await prisma.evidencePack.findUnique({
    where: { id: packId },
    include: { user: { select: { name: true, id: true } }, explainChecks: true },
  });
  if (!pack || !(await canAccessFresher(user, pack.userId))) notFound();
  const flags = (pack.aiFlags as unknown as PackFlag[]) ?? [];
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`${pack.user.name} · ${pack.title}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <PackStatusBadge status={pack.status} />
            <Link className="underline" href={`/mentor/freshers/${pack.user.id}`}>
              Profile
            </Link>
            <a className="underline" href={`/api/evidence/${pack.id}/export?format=pdf`}>
              PDF
            </a>
            <a className="underline" href={`/api/evidence/${pack.id}/export?format=md`}>
              Markdown
            </a>
          </span>
        }
      />
      {flags.length > 0 && (
        <Alert tone="warn" title={`AI assistant flagged ${flags.length} section(s)`}>
          {flags.map((f) => `${f.section}: ${f.issue}`).join(" · ")}
        </Alert>
      )}
      {pack.explainChecks.map((c) => (
        <Alert key={c.id} tone={c.status === "PASSED" ? "good" : c.status === "FLAGGED" ? "warn" : "info"}>
          Explain-it check: {c.status.toLowerCase()} ·{" "}
          <Link className="underline" href={`/mentor/explain/${c.id}`}>
            view
          </Link>
        </Alert>
      ))}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-3">
          {PACK_SECTIONS.map((s) => (
            <Card key={s.key}>
              <CardHeader className="pb-2">
                <CardTitle>{s.label}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm">
                  {pack[s.key] || <span className="text-ink-muted">(empty)</span>}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle>Review</CardTitle>
          </CardHeader>
          <CardContent>
            {pack.status === "SUBMITTED" ? (
              <PackReviewForm packId={pack.id} />
            ) : (
              <p className="text-sm text-ink-muted">
                {pack.status === "DRAFT"
                  ? "Not submitted yet."
                  : `Reviewed: ${pack.mentorComment ?? pack.status}`}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
