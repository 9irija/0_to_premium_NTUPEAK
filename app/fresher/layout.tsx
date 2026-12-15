import { requirePageRole } from "@/lib/auth/rbac";
import { AppShell } from "@/components/shell/app-shell";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole("FRESHER");
  return <AppShell user={user}>{children}</AppShell>;
}
