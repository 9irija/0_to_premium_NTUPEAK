import Link from "next/link";
import { prisma } from "@/lib/db";
import { meetsAcceptance } from "@/lib/domain/tfad";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, StatusPill } from "@/components/ui/feedback";
import { Table, Td, Th } from "@/components/ui/table";
import { PackStatusBadge } from "./pack-status";
import { fmtDate } from "@/lib/utils";

export async function StageCTable({
  userId,
  viewer,
  editSlot,
}: {
  userId: string;
  viewer: "FRESHER" | "MENTOR";
  editSlot?: (taskId: string) => React.ReactNode;
}) {
  const [tasks, user] = await Promise.all([
    prisma.stageCTask.findMany({
      where: { userId },
      orderBy: { startDate: "asc" },
      include: { evidencePack: { select: { id: true, status: true } } },
    }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { tfadTaskId: true } }),
  ]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Stage C tracker</CardTitle>
        <CardDescription>Real client tasks logged by the mentor: Shadow → Co-Lead → Lead.</CardDescription>
      </CardHeader>
      <CardContent>
        {tasks.length === 0 ? (
          <EmptyState title="No Stage C tasks yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Type</Th>
                <Th>Task</Th>
                <Th>Dates</Th>
                <Th>Review rounds</Th>
                <Th>Defects pre / post (major·minor)</Th>
                <Th>Accepted</Th>
                <Th>Feedback</Th>
                <Th>More work</Th>
                <Th>Evidence</Th>
                {editSlot && (
                  <Th>
                    <span className="sr-only">Edit</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id} className={t.id === user.tfadTaskId ? "bg-good-bg/50" : undefined}>
                  <Td className="whitespace-nowrap">{t.type.replace("_", "-")}</Td>
                  <Td>
                    <p className="font-medium">{t.title}</p>
                    <p className="text-xs text-ink-muted">
                      {t.client}
                      {t.id === user.tfadTaskId ? " · first accepted client work" : ""}
                    </p>
                    {t.clientFeedbackComment && (
                      <p className="mt-1 text-xs italic text-ink-muted">
                        &ldquo;{t.clientFeedbackComment}&rdquo;
                      </p>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs">
                    {fmtDate(t.startDate)} → {t.deliveredDate ? fmtDate(t.deliveredDate) : "in progress"}
                  </Td>
                  <Td className="tabular-nums">{t.reviewRounds}</Td>
                  <Td className="tabular-nums">
                    {t.majorDefectsPre}·{t.minorDefectsPre} / {t.majorDefectsPost}·{t.minorDefectsPost}
                  </Td>
                  <Td>
                    {t.type === "SHADOW" ? (
                      <span className="text-xs text-ink-muted">shadow</span>
                    ) : (
                      <StatusPill
                        ok={meetsAcceptance(t)}
                        okLabel={t.firstPassAccepted ? "First pass" : "Accepted"}
                        noLabel={t.deliveredDate ? "Not accepted" : "Pending"}
                      />
                    )}
                  </Td>
                  <Td className="tabular-nums">
                    {t.clientFeedbackScore ? `${t.clientFeedbackScore}/5` : "–"}
                  </Td>
                  <Td>{t.moreWorkGiven ? "Yes" : "No"}</Td>
                  <Td>
                    {t.evidencePack ? (
                      viewer === "FRESHER" ? (
                        <Link href={`/fresher/evidence/${t.evidencePack.id}`}>
                          <PackStatusBadge status={t.evidencePack.status} />
                        </Link>
                      ) : (
                        <Link href={`/mentor/evidence/${t.evidencePack.id}`}>
                          <PackStatusBadge status={t.evidencePack.status} />
                        </Link>
                      )
                    ) : (
                      "–"
                    )}
                  </Td>
                  {editSlot && <Td>{editSlot(t.id)}</Td>}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
