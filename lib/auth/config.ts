import type { NextAuthConfig } from "next-auth";

export type AppRole = "FRESHER" | "MENTOR" | "ADMIN";

export const ROLE_HOME: Record<AppRole, string> = { FRESHER: "/fresher", MENTOR: "/mentor", ADMIN: "/admin" };

/** Route-prefix access rules. ADMIN can open mentor pages (superset); mentors cannot open admin pages. */
export const ROUTE_RULES: { prefix: string; roles: AppRole[] }[] = [
  { prefix: "/fresher", roles: ["FRESHER"] },
  { prefix: "/mentor", roles: ["MENTOR", "ADMIN"] },
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/api/evidence", roles: ["FRESHER", "MENTOR", "ADMIN"] },
];

export function allowedRoles(pathname: string): AppRole[] | null {
  return ROUTE_RULES.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`))?.roles ?? null;
}

/** Edge-safe Auth.js config (no Prisma/bcrypt): used by middleware and extended in lib/auth/index.ts. */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  trustHost: true,
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const roles = allowedRoles(pathname);
      if (!roles) return true;
      const role = (auth?.user as { role?: AppRole } | undefined)?.role;
      if (!role) {
        if (pathname.startsWith("/api/")) return Response.json({ error: "Unauthorized" }, { status: 401 });
        return false;
      }
      if (!roles.includes(role)) {
        if (pathname.startsWith("/api/")) return Response.json({ error: "Forbidden" }, { status: 403 });
        return Response.redirect(new URL(ROLE_HOME[role], request.nextUrl));
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: AppRole }).role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.id as string;
        (session.user as { role?: AppRole }).role = token.role as AppRole;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
