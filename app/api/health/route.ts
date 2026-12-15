import { prisma } from "@/lib/db";
import { aiStatus } from "@/lib/ai/llm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({
      ok: true,
      db: "up",
      ai: aiStatus(),
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503 });
  }
}
