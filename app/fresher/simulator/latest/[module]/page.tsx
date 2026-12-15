import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";

/** Shortcut used by the guided tour: the fresher's latest judged session for a module. */
export default async function LatestSession({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const user = await requirePageRole("FRESHER");
  const j = await prisma.judgement.findFirst({
    where: { userId: user.id, module, sessionId: { not: null } },
    orderBy: { createdAt: "desc" },
  });
  if (!j?.sessionId) notFound();
  redirect(`/fresher/simulator/${j.sessionId}/debrief`);
}
