import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { scenarioVersions } from "@/lib/services/scenarios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ScenarioEditor } from "./editor";
import { fmtDate } from "@/lib/utils";

export default async function EditScenario({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requirePageRole("ADMIN");
  const latest = await prisma.scenario.findFirst({ where: { slug }, orderBy: { version: "desc" } });
  if (!latest) notFound();
  const versions = await scenarioVersions(slug);
  const { slug: _s, version: _v, ...editable } = latest.content as Record<string, unknown>;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Edit: ${latest.title}`}
        description={
          <>
            <Link className="underline" href="/admin/scenarios">
              All scenarios
            </Link>{" "}
            · editing v{latest.version}; saving creates v{latest.version + 1}. Validated against the scenario
            schema before saving.
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <ScenarioEditor slug={slug} initial={JSON.stringify(editable, null, 2)} />
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Versions</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {versions.map((v) => (
                <li key={v.id}>
                  v{v.version} · {fmtDate(v.createdAt)} · {v.createdBy?.name ?? "seed"}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
