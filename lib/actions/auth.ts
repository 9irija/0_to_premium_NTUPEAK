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

/** Synthetic demo logins. Defaults match prisma/seed, so a deploy works without setting DEMO_* vars. */
const DEMO: Record<string, [string, string]> = {
  FRESHER: [
    process.env.DEMO_FRESHER_EMAIL || "linh@zerotopremium.dev",
    process.env.DEMO_FRESHER_PASSWORD || "linh-demo-123",
  ],
  MENTOR: [
    process.env.DEMO_MENTOR_EMAIL || "minh@zerotopremium.dev",
    process.env.DEMO_MENTOR_PASSWORD || "minh-demo-123",
  ],
  ADMIN: [
    process.env.DEMO_ADMIN_EMAIL || "admin@zerotopremium.dev",
    process.env.DEMO_ADMIN_PASSWORD || "admin-demo-123",
  ],
};

/** One-click demo sign-in (only when NEXT_PUBLIC_DEMO_MODE=true). */
export async function demoLoginAction(role: "FRESHER" | "MENTOR" | "ADMIN", redirectTo?: string) {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "true") throw new Error("Demo mode is off.");
  const [email, password] = DEMO[role] ?? [];
  if (!email || !password) throw new Error("Demo credentials are not configured.");
  await signIn("credentials", {
    email,
    password,
    redirectTo:
      redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
        ? redirectTo
        : await homeFor(email),
  });
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
