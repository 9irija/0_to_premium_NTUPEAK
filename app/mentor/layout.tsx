import { requirePageRole } from "@/lib/auth/rbac";
import { AppShell } from "@/components/shell/app-shell";

export const dynamic = "force-dynamic";
// AI judge and agent calls can take several seconds on a real provider (Vercel function limit).
export const maxDuration = 60;

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole("MENTOR", "ADMIN");
  return <AppShell user={user}>{children}</AppShell>;
}
