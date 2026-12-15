"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth/rbac";
import { prisma } from "@/lib/db";
import { safeParseScenario } from "@/lib/scenarios/schema";
import { audit } from "@/lib/services/audit";
import { run } from "./result";

/** Save an edited scenario as a NEW version (previous versions are kept for past sessions). */
export async function saveScenarioAction(slug: string, json: string) {
  return run(async () => {
    const user = await requireRole("ADMIN");
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch (e) {
      throw Object.assign(new Error(`Invalid JSON: ${(e as Error).message}`), { name: "GateError" });
    }
    const latest = await prisma.scenario.findFirst({ where: { slug }, orderBy: { version: "desc" } });
    const version = (latest?.version ?? 0) + 1;
    const parsed = safeParseScenario({ ...(raw as object), slug, version });
    if (!parsed.success) {
      throw Object.assign(
        new Error(
          parsed.error.issues
            .slice(0, 5)
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        ),
        { name: "GateError" },
      );
    }
    const s = parsed.data;
    const created = await prisma.scenario.create({
      data: {
        slug,
        version,
        module: s.module,
        industry: s.persona.industry,
        title: s.title,
        content: s as unknown as Prisma.InputJsonValue,
        createdById: user.id,
      },
    });
    await audit(prisma, {
      actorId: user.id,
      action: "scenario.version_created",
      entityType: "Scenario",
      entityId: created.id,
      after: { slug, version },
    });
    revalidatePath("/admin/scenarios");
    return { version };
  });
}

export async function toggleScenarioAction(slug: string, active: boolean) {
  return run(async () => {
    const user = await requireRole("ADMIN");
    await prisma.scenario.updateMany({ where: { slug }, data: { isActive: active } });
    await audit(prisma, {
      actorId: user.id,
      action: active ? "scenario.activated" : "scenario.deactivated",
      entityType: "Scenario",
      entityId: slug,
    });
    revalidatePath("/admin/scenarios");
    return undefined;
  });
}

export async function updateBaselineAction(batchId: string, days: number) {
  return run(async () => {
    const user = await requireRole("ADMIN");
    if (!Number.isFinite(days) || days <= 0 || days > 400)
      throw Object.assign(new Error("Baseline must be between 1 and 400 working days."), {
        name: "GateError",
      });
    const before = await prisma.batch.findUniqueOrThrow({ where: { id: batchId } });
    await prisma.batch.update({ where: { id: batchId }, data: { baselineTfadDays: days } });
    await audit(prisma, {
      actorId: user.id,
      action: "batch.baseline_updated",
      entityType: "Batch",
      entityId: batchId,
      before: { baselineTfadDays: before.baselineTfadDays },
      after: { baselineTfadDays: days },
    });
    revalidatePath("/admin");
    return undefined;
  });
}
