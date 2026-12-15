import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/rbac";
import { alertsFor, readiness } from "@/lib/domain/gates";
import { getFresherSnapshot } from "./snapshot";

/** Freshers a mentor may see: their mentees (admins see everyone). */
export function fresherScope(user: SessionUser) {
  return user.role === "ADMIN"
    ? { role: "FRESHER" as const }
    : { role: "FRESHER" as const, mentorId: user.id };
}

export async function mentorOverview(user: SessionUser) {
  const freshers = await prisma.user.findMany({
    where: fresherScope(user),
    orderBy: { name: "asc" },
    include: { batch: { select: { name: true } }, mentor: { select: { name: true } } },
  });
  const rows = await Promise.all(
    freshers.map(async (f) => {
      const snap = await getFresherSnapshot(f.id);
      const r = readiness(snap);
      const last = [...snap.judgements].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      return { f, readiness: r, alerts: alertsFor(snap), lastGrade: last?.grade ?? null };
    }),
  );
  const reviews = await prisma.reviewItem.findMany({
    where: { status: "OPEN", fresher: fresherScope(user) },
    orderBy: { createdAt: "desc" },
    include: { fresher: { select: { name: true, id: true } } },
  });
  return { rows, reviews };
}

export function reviewHref(r: { type: string; refId: string }) {
  switch (r.type) {
    case "EVIDENCE_PACK":
      return `/mentor/evidence/${r.refId}`;
    case "EXPLAIN_FLAG":
      return `/mentor/explain/${r.refId}`;
    default:
      return `/mentor/judgements/${r.refId}`;
  }
}

export const REVIEW_LABEL: Record<string, string> = {
  EVIDENCE_PACK: "Evidence pack",
  JUDGE_DISAGREEMENT: "Judge disagreement",
  JUDGE_INVALID: "Invalid judge output",
  EXPLAIN_FLAG: "Explain-it flag",
  STAGE_APPROVAL: "Stage approval",
};
