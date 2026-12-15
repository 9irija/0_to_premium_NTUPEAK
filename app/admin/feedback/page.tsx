import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { FEEDBACK_MODULES } from "@/lib/domain/config";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { GroupedBars } from "@/components/charts/bars";
import { AskAlumni } from "@/components/domain/ask-alumni";

export default async function ModuleFeedbackPage() {
  await requirePageRole("ADMIN");
  const rows = await prisma.moduleFeedback.findMany({
    include: { batch: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const batchNames = [...new Set(rows.map((r) => r.batch.name))].sort();
  const data = FEEDBACK_MODULES.map((m) => {
    const row: Record<string, string | number | null> = { module: m };
    for (const b of batchNames) {
      const vals = rows.filter((r) => r.module === m && r.batch.name === b).map((r) => r.usefulness);
      row[b] = vals.length ? Math.round((vals.reduce((a, c) => a + c, 0) / vals.length) * 10) / 10 : null;
    }
    return row;
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Module usefulness (alumni feedback)"
        description="How useful each module was, per batch (1–5), and the tips freshers left for the next batch."
      />
      <Card>
        <CardHeader>
          <CardTitle>Average usefulness by module and batch</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length ? (
            <GroupedBars
              data={data}
              nameKey="module"
              series={batchNames}
              title="Average usefulness (1–5)"
              domain={[0, 5]}
            />
          ) : (
            <EmptyState title="No feedback yet" />
          )}
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Latest tips</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex max-h-[480px] flex-col gap-2 overflow-y-auto text-sm">
              {rows
                .filter((r) => r.tip)
                .slice(0, 40)
                .map((r) => (
                  <li key={r.id} className="rounded-md border border-line p-2">
                    <span className="text-xs text-ink-muted">
                      {r.batch.name} · {r.module} · {r.usefulness}/5
                    </span>
                    <p>{r.tip}</p>
                  </li>
                ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Ask previous batches</CardTitle>
            <CardDescription>The same retrieval chat freshers use.</CardDescription>
          </CardHeader>
          <CardContent>
            <AskAlumni />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
