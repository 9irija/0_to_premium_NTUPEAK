import { Badge } from "@/components/ui/badge";

export function PackStatusBadge({ status }: { status: string }) {
  const map: Record<string, { v: "neutral" | "default" | "good" | "warn"; l: string }> = {
    DRAFT: { v: "neutral", l: "Draft" },
    SUBMITTED: { v: "default", l: "Submitted · awaiting mentor" },
    APPROVED: { v: "good", l: "✓ Approved" },
    CHANGES_REQUESTED: { v: "warn", l: "Changes requested" },
  };
  const s = map[status] ?? { v: "neutral" as const, l: status };
  return <Badge variant={s.v}>{s.l}</Badge>;
}
