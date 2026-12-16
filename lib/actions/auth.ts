"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/auth/config";
import { prisma } from "@/lib/db";

/** Send each role straight to its home so the client never lands on the bare "/" redirect page. */
async function homeFor(email: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { role: true },
  });
  return user ? ROLE_HOME[user.role] : "/";
}

export async function loginAction(_prev: { error?: string } | undefined, formData: FormData) {
  try {
    const email = String(formData.get("email") ?? "");
    await signIn("credentials", {
      email,
      password: String(formData.get("password") ?? ""),
      redirectTo: await homeFor(email),
    });
    return {};
  } catch (err) {
    if (err instanceof AuthError) return { error: "Invalid email or password." };
    throw err;
  }
}

type DemoRole = "FRESHER" | "MENTOR" | "ADMIN" | "STRUGGLING";

/** Synthetic demo logins, matching prisma/seed. A deploy works without any DEMO_* variables. */
const DEMO_DEFAULTS: Record<DemoRole, [string, string]> = {
  FRESHER: ["linh@zerotopremium.dev", "linh-demo-123"],
  MENTOR: ["minh@zerotopremium.dev", "minh-demo-123"],
  ADMIN: ["admin@zerotopremium.dev", "admin-demo-123"],
  /** Negative example: Tuan, a struggling fresher (two C grades, a flagged explain-it check). */
  STRUGGLING: ["tran.minh.tuan@zerotopremium.dev", "fresher-demo-123"],
};

/** Read an env value, dropping whitespace and quotes pasted into a hosting dashboard by mistake. */
function cleanEnv(name: string): string | undefined {
  const v = process.env[name]?.trim().replace(/^["']|["']$/g, "");
  return v || undefined;
}

function demoCandidates(role: DemoRole): [string, string][] {
  const [email, password] = DEMO_DEFAULTS[role];
  const fromEnv: [string, string] = [
    cleanEnv(`DEMO_${role}_EMAIL`) ?? email,
    cleanEnv(`DEMO_${role}_PASSWORD`) ?? password,
  ];
  const same = fromEnv[0] === email && fromEnv[1] === password;
  return same ? [fromEnv] : [fromEnv, [email, password]];
}

/**
 * One-click demo sign-in (only when NEXT_PUBLIC_DEMO_MODE=true). Returns an error message instead of
 * throwing, so a misconfigured deploy shows a readable message rather than a crash page.
 */
export async function demoLoginAction(role: DemoRole, redirectTo?: string): Promise<{ error?: string }> {
  if (cleanEnv("NEXT_PUBLIC_DEMO_MODE") !== "true") return { error: "Demo mode is off on this server." };
  const safeRedirect =
    redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//") ? redirectTo : undefined;
  for (const [email, password] of demoCandidates(role)) {
    try {
      await signIn("credentials", { email, password, redirectTo: safeRedirect ?? (await homeFor(email)) });
      return {};
    } catch (err) {
      if (!(err instanceof AuthError)) throw err; // includes the success redirect
      console.error(`[demo-login] ${role} sign-in rejected for ${email}: ${err.type}`);
    }
  }
  return {
    error: "Demo sign-in failed. The demo accounts may not be seeded in this database (run npm run db:seed).",
  };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
