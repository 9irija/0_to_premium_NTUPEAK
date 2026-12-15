import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { auth } from "./index";
import { ROLE_HOME, type AppRole } from "./config";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export async function currentUser(): Promise<SessionUser | null> {
  const session = await auth();
  const u = session?.user as Partial<SessionUser> | undefined;
  if (!u?.id || !u.role) return null;
  return { id: u.id, name: u.name ?? "", email: u.email ?? "", role: u.role };
}

/** For pages: redirect to login, or to the user's own home if their role is not allowed. */
export async function requirePageRole(...roles: AppRole[]): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect(ROLE_HOME[user.role]);
  return user;
}

/** For server actions and API routes: throw instead of redirecting. */
export async function requireRole(...roles: AppRole[]): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) throw new ForbiddenError("Please sign in.");
  if (roles.length && !roles.includes(user.role)) throw new ForbiddenError();
  return user;
}

/** Freshers see themselves; mentors see their assigned mentees; admins see everyone. */
export async function canAccessFresher(user: SessionUser, fresherId: string): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  if (user.role === "FRESHER") return user.id === fresherId;
  const f = await prisma.user.findUnique({ where: { id: fresherId }, select: { mentorId: true } });
  return f?.mentorId === user.id;
}

export async function assertFresherAccess(user: SessionUser, fresherId: string) {
  if (!(await canAccessFresher(user, fresherId)))
    throw new ForbiddenError("You can only access your own freshers' records.");
}
