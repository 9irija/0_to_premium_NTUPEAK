import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { ToggleScenario } from "./toggle";
import { fmtDate } from "@/lib/utils";

export default async function ScenariosAdmin() {
  await requirePageRole("ADMIN");
  const rows = await prisma.scenario.findMany({
    orderBy: [{ module: "asc" }, { slug: "asc" }, { version: "desc" }],
    include: { _count: { select: { sessions: true } } },
  });
  const latest = new Map<string, (typeof rows)[number] & { versions: number; sessions: number }>();
  for (const r of rows) {
    const e = latest.get(r.slug);
    if (!e) latest.set(r.slug, { ...r, versions: 1, sessions: r._count.sessions });
    else {
      e.versions += 1;
      e.sessions += r._count.sessions;
    }
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Scenarios and rubrics"
        description="Versioned scenario definitions (persona, hidden requirements, events, AI artifacts with seeded flaws, rubric). Editing creates a new version; past sessions keep the version they used."
      />
      <Card>
        <CardContent className="pt-5">
          <Table>
            <thead>
              <tr>
                <Th>Module</Th>
                <Th>Scenario</Th>
                <Th>Industry</Th>
                <Th>Latest</Th>
                <Th>Sessions</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {[...latest.values()].map((s) => (
                <tr key={s.slug}>
                  <Td>
                    <Badge>{s.module}</Badge>
                  </Td>
                  <Td>
                    <p className="font-medium">{s.title}</p>
                    <p className="font-mono text-xs text-ink-muted">{s.slug}</p>
                  </Td>
                  <Td>{s.industry}</Td>
                  <Td>
                    v{s.version}{" "}
                    <span className="text-xs text-ink-muted">
                      ({s.versions} version{s.versions > 1 ? "s" : ""}, {fmtDate(s.createdAt)})
                    </span>
                  </Td>
                  <Td className="tabular-nums">{s.sessions}</Td>
                  <Td>
                    <ToggleScenario slug={s.slug} active={s.isActive} />
                  </Td>
                  <Td>
                    <Link className="text-brand-600 underline" href={`/admin/scenarios/${s.slug}`}>
                      Edit
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
