import Link from "next/link";
import { LogOut } from "lucide-react";
import type { SessionUser } from "@/lib/auth/rbac";
import { logoutAction } from "@/lib/actions/auth";
import { aiStatus } from "@/lib/ai/llm";
import { NavLinks, type NavItem } from "./nav-links";

const NAV: Record<SessionUser["role"], NavItem[]> = {
  FRESHER: [
    { href: "/fresher", label: "Dashboard" },
    { href: "/fresher/training", label: "A · Training" },
    { href: "/fresher/viva", label: "A · Viva" },
    { href: "/fresher/simulator", label: "B · AI Simulator" },
    { href: "/fresher/evidence", label: "B · Evidence packs" },
    { href: "/fresher/readiness", label: "C · Readiness" },
    { href: "/fresher/feedback", label: "Alumni feedback" },
  ],
  MENTOR: [
    { href: "/mentor", label: "Dashboard" },
    { href: "/mentor/reviews", label: "Pending reviews" },
  ],
  ADMIN: [
    { href: "/admin", label: "Analytics" },
    { href: "/admin/scenarios", label: "Scenarios" },
    { href: "/admin/feedback", label: "Module feedback" },
    { href: "/admin/audit", label: "Audit log" },
    { href: "/mentor", label: "Mentor view" },
  ],
};

export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const ai = aiStatus();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="text-lg font-bold tracking-tight text-brand-700">
            0 to Premium
          </Link>
          <NavLinks items={NAV[user.role]} />
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span
              className="hidden rounded-full border border-line px-2 py-0.5 text-xs text-ink-muted md:inline"
              title="Configured AI provider"
            >
              AI: {ai.isMock ? "mock (no key)" : `${ai.provider} · ${ai.model}`}
              {ai.panel ? ` + ${ai.panel}` : ""}
            </span>
            <span className="text-ink-muted">
              {user.name} ·{" "}
              <span className="font-medium text-ink">
                {user.role === "ADMIN" ? "PM / Admin" : user.role === "MENTOR" ? "Mentor" : "Fresher"}
              </span>
            </span>
            <form action={logoutAction}>
              <button
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-ink-muted hover:bg-canvas hover:text-ink"
                aria-label="Sign out"
              >
                <LogOut className="size-4" aria-hidden /> <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}
