import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Table, Td, Th } from "@/components/ui/table";
import { PackStatusBadge } from "@/components/domain/pack-status";
import { fmtDate } from "@/lib/utils";

export default async function EvidenceList() {
  const user = await requirePageRole("FRESHER");
  const packs = await prisma.evidencePack.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { stageCTask: { select: { type: true } } },
  });
  return (
    <div>
      <PageHeader
        title="Evidence packs"
        description="One per simulator task and per Stage C deliverable. Your mentor reviews them; export them as PDF or Markdown to share with clients during the trial ticket."
      />
      <Card>
        <CardContent className="pt-5">
          {packs.length === 0 ? (
            <EmptyState title="No evidence packs yet">
              Finish a simulator session or get a Stage C task logged by your mentor.
            </EmptyState>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Created</Th>
                  <Th>Title</Th>
                  <Th>Source</Th>
                  <Th>Status</Th>
                  <Th>Export</Th>
                </tr>
              </thead>
              <tbody>
                {packs.map((p) => (
                  <tr key={p.id}>
                    <Td>{fmtDate(p.createdAt)}</Td>
                    <Td>
                      <Link
                        className="font-medium text-brand-600 underline"
                        href={`/fresher/evidence/${p.id}`}
                      >
                        {p.title}
                      </Link>
                    </Td>
                    <Td>
                      {p.sessionId
                        ? "Simulator"
                        : p.stageCTask
                          ? `Stage C · ${p.stageCTask.type.replace("_", "-")}`
                          : "–"}
                    </Td>
                    <Td>
                      <PackStatusBadge status={p.status} />
                    </Td>
                    <Td className="whitespace-nowrap">
                      <a
                        className="text-brand-600 underline"
                        href={`/api/evidence/${p.id}/export?format=pdf`}
                      >
                        PDF
                      </a>{" "}
                      ·{" "}
                      <a className="text-brand-600 underline" href={`/api/evidence/${p.id}/export?format=md`}>
                        Markdown
                      </a>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
