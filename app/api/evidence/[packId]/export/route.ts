import { prisma } from "@/lib/db";
import { canAccessFresher, currentUser } from "@/lib/auth/rbac";
import { packToMarkdown, packToPdf } from "@/lib/services/export";

export async function GET(req: Request, { params }: { params: Promise<{ packId: string }> }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { packId } = await params;
  const pack = await prisma.evidencePack.findUnique({
    where: { id: packId },
    include: { user: { select: { name: true } } },
  });
  if (!pack) return Response.json({ error: "Not found" }, { status: 404 });
  if (!(await canAccessFresher(user, pack.userId)))
    return Response.json({ error: "Forbidden" }, { status: 403 });
  const format = new URL(req.url).searchParams.get("format") === "md" ? "md" : "pdf";
  const data = {
    title: pack.title,
    fresherName: pack.user.name,
    status: pack.status,
    submittedAt: pack.submittedAt,
    mentorComment: pack.mentorComment,
    understanding: pack.understanding,
    clarifications: pack.clarifications,
    aiGenerated: pack.aiGenerated,
    verification: pack.verification,
    changes: pack.changes,
    risks: pack.risks,
    aiLog: (pack.aiLog as { source: string; prompt: string; output: string }[]) ?? [],
  };
  const slug =
    pack.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "evidence-pack";
  if (format === "md") {
    return new Response(packToMarkdown(data), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}.md"`,
      },
    });
  }
  const pdf = await packToPdf(data);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${slug}.pdf"`,
    },
  });
}
