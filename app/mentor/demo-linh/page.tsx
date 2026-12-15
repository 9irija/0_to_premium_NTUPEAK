import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";

/** Guided-tour shortcut to the demo fresher's profile. */
export default async function DemoLinh() {
  await requirePageRole("MENTOR", "ADMIN");
  const linh = await prisma.user.findUnique({
    where: { email: process.env.DEMO_FRESHER_EMAIL ?? "linh@zerotopremium.dev" },
  });
  if (!linh) notFound();
  redirect(`/mentor/freshers/${linh.id}`);
}
