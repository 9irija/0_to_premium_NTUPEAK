import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { Table, Td, Th } from "@/components/ui/table";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  await requirePageRole("ADMIN");
  const sp = await searchParams;
  const logs = await prisma.auditLog.findMany({
    where: sp.action ? { action: { startsWith: sp.action } } : {},
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { actor: { select: { name: true } } },
  });
  const filters = ["score.", "stage.", "evidence.", "stagec.", "tfad.", "scenario.", "batch."];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Audit log"
        description="Score overrides, stage approvals and other sensitive changes. Append-only."
      />
      <nav aria-label="Filter audit log" className="flex flex-wrap gap-2 text-sm">
        <a
          href="/admin/audit"
          className={`rounded-md border px-2 py-1 ${!sp.action ? "border-brand-500 bg-brand-50" : "border-line"}`}
        >
          All
        </a>
        {filters.map((f) => (
          <a
            key={f}
            href={`/admin/audit?action=${f}`}
            className={`rounded-md border px-2 py-1 ${sp.action === f ? "border-brand-500 bg-brand-50" : "border-line"}`}
          >
            {f.replace(".", "")}
          </a>
        ))}
      </nav>
      <Card>
        <CardContent className="pt-5">
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th>Before → after</Th>
                <Th>Comment</Th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <Td className="whitespace-nowrap text-xs">
                    {l.createdAt.toISOString().replace("T", " ").slice(0, 16)}
                  </Td>
                  <Td>{l.actor.name}</Td>
                  <Td className="font-mono text-xs">{l.action}</Td>
                  <Td className="text-xs">{l.entityType}</Td>
                  <Td className="max-w-md text-xs break-words">
                    {l.before ? JSON.stringify(l.before) : "–"} → {l.after ? JSON.stringify(l.after) : "–"}
                  </Td>
                  <Td className="text-xs">{l.comment ?? ""}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
