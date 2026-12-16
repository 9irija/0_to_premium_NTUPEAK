import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";

const TUAN_EMAIL = "tran.minh.tuan@zerotopremium.dev";

/** Negative example: Tuan's latest simulator judgement (with transcript), or his profile with ?view=profile. */
export default async function DemoTuan({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requirePageRole("MENTOR", "ADMIN");
  const tuan = await prisma.user.findUnique({ where: { email: TUAN_EMAIL } });
  if (!tuan) notFound();
  const { view } = await searchParams;
  if (view !== "profile") {
    const latest = await prisma.judgement.findFirst({
      where: { userId: tuan.id, sessionId: { not: null } },
      orderBy: { createdAt: "desc" },
    });
    if (latest) redirect(`/mentor/judgements/${latest.id}`);
  }
  redirect(`/mentor/freshers/${tuan.id}`);
}
