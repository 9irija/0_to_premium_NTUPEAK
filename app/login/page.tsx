import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/rbac";
import { ROLE_HOME } from "@/lib/auth/config";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  const demo = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  return (
    <main id="main" className="mx-auto grid min-h-[80vh] max-w-5xl items-center gap-10 p-6 md:grid-cols-2">
      <section>
        <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">
          FPT Software Nha Trang
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">0 to Premium</h1>
        <p className="mt-3 text-lg text-ink-muted">
          An AI simulator that replaces <em>time served</em> with <em>evidence</em>, so freshers reach their
          first accepted customer deliverable sooner, without lowering quality.
        </p>
        <ul className="mt-6 space-y-2 text-sm text-ink-muted">
          <li>• Practise real client situations safely: easy, scope-changing and unresponsive clients.</li>
          <li>• Evidence-backed scores, evidence packs and an explain-it check for AI-assisted work.</li>
          <li>
            • Readiness gates, a Stage C tracker and a count of working days until your first client-accepted
            work.
          </li>
        </ul>
      </section>
      <LoginForm demo={demo} />
    </main>
  );
}
