import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { fresherScope, reviewHref, REVIEW_LABEL } from "@/lib/services/mentor";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDate } from "@/lib/utils";

export default async function ReviewsPage() {
  const user = await requirePageRole("MENTOR", "ADMIN");
  const [open, resolved] = await Promise.all([
    prisma.reviewItem.findMany({
      where: { status: "OPEN", fresher: fresherScope(user) },
      orderBy: { createdAt: "desc" },
      include: { fresher: { select: { name: true } } },
    }),
    prisma.reviewItem.findMany({
      where: { status: "RESOLVED", fresher: fresherScope(user) },
      orderBy: { resolvedAt: "desc" },
      take: 15,
      include: { fresher: { select: { name: true } } },
    }),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pending reviews"
        description="Evidence packs, judge disagreements, rejected judge outputs and explain-it flags."
      />
      <Card>
        <CardContent className="pt-5">
          {open.length === 0 ? (
            <EmptyState title="All caught up" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Raised</Th>
                  <Th>Type</Th>
                  <Th>Fresher</Th>
                  <Th>Summary</Th>
                  <Th>
                    <span className="sr-only">Open</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {open.map((r) => (
                  <tr key={r.id}>
                    <Td className="whitespace-nowrap">{fmtDate(r.createdAt)}</Td>
                    <Td>
                      <Badge variant={r.type === "EVIDENCE_PACK" ? "default" : "warn"}>
                        {REVIEW_LABEL[r.type]}
                      </Badge>
                    </Td>
                    <Td>{r.fresher.name}</Td>
                    <Td>{r.summary}</Td>
                    <Td>
                      <Link className="text-brand-600 underline" href={reviewHref(r)}>
                        Review
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>
      {resolved.length > 0 && (
        <Card>
          <CardContent className="pt-5">
            <h2 className="mb-2 font-semibold">Recently resolved</h2>
            <ul className="flex flex-col gap-1 text-sm text-ink-muted">
              {resolved.map((r) => (
                <li key={r.id}>
                  {fmtDate(r.resolvedAt)} · {REVIEW_LABEL[r.type]} · {r.fresher.name}: {r.resolution}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
