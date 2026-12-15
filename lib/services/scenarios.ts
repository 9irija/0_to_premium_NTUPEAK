import { prisma } from "@/lib/db";
import { parseScenario, type Scenario } from "@/lib/scenarios/schema";

export interface ScenarioRow {
  id: string;
  slug: string;
  version: number;
  module: string;
  industry: string;
  title: string;
  isActive: boolean;
  createdAt: Date;
  scenario: Scenario;
}

function toRow(r: {
  id: string;
  slug: string;
  version: number;
  module: string;
  industry: string;
  title: string;
  isActive: boolean;
  createdAt: Date;
  content: unknown;
}): ScenarioRow {
  return {
    id: r.id,
    slug: r.slug,
    version: r.version,
    module: r.module,
    industry: r.industry,
    title: r.title,
    isActive: r.isActive,
    createdAt: r.createdAt,
    scenario: parseScenario(r.content),
  };
}

/** Latest version of each active scenario, ordered by module. */
export async function listActiveScenarios(): Promise<ScenarioRow[]> {
  const rows = await prisma.scenario.findMany({
    where: { isActive: true },
    orderBy: [{ slug: "asc" }, { version: "desc" }],
  });
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.slug)) latest.set(r.slug, r);
  return [...latest.values()]
    .map(toRow)
    .sort((a, b) => a.module.localeCompare(b.module) || a.title.localeCompare(b.title));
}

export async function getScenarioRow(id: string): Promise<ScenarioRow | null> {
  const r = await prisma.scenario.findUnique({ where: { id } });
  return r ? toRow(r) : null;
}

export async function scenarioVersions(slug: string) {
  return prisma.scenario.findMany({
    where: { slug },
    orderBy: { version: "desc" },
    select: {
      id: true,
      version: true,
      isActive: true,
      createdAt: true,
      createdBy: { select: { name: true } },
    },
  });
}
