import { scoreToGrade, toMarks, type CompetencyResult } from "@/lib/domain/grading";
import { businessRules } from "@/lib/domain/config";
import type { DeterministicResult } from "@/lib/scenarios/engine";
import type { Scenario } from "@/lib/scenarios/schema";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, GradeBadge, LevelBadge, StatusPill } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";

export interface JudgementData {
  id: string;
  module: string;
  judgeModel: string;
  overallScore: number;
  originalOverall: number;
  grade: string;
  passed: boolean;
  valid: boolean;
  validationErrors: string[];
  overridden: boolean;
  competencies: CompetencyResult[];
  originalCompetencies: CompetencyResult[];
  deterministic: Partial<DeterministicResult> & { synthetic?: boolean };
  panel: { model: string; scores: Record<string, number>; maxDiff: number; disagreement: boolean } | null;
  overrides: {
    competency: string | null;
    originalScore: number;
    newScore: number;
    comment: string;
    mentorName: string;
    createdAt: Date;
  }[];
}

export function JudgementSummary({ j }: { j: JudgementData }) {
  const total = businessRules.rubricTotalMarks;
  const weightSum = j.competencies.reduce((sum, c) => sum + c.weight, 0) || 1;
  const capped = scoreToGrade(j.overallScore) !== j.grade;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Overall</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums" data-testid="overall-score">
            {j.overallScore}%
          </p>
          <p className="text-xs text-ink-muted tabular-nums" data-testid="overall-marks">
            {toMarks(j.overallScore)} / {total} marks
          </p>
          {j.overridden && j.originalOverall !== j.overallScore && (
            <p className="text-xs text-ink-muted">Judge: {j.originalOverall}</p>
          )}
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Grade</p>
          <p className="mt-1">
            <GradeBadge grade={j.grade} />
          </p>
          {capped && (
            <p className="mt-1 text-xs text-ink-muted">
              Capped at {j.grade}: a competency is Underprepared (score alone: {scoreToGrade(j.overallScore)}
              ).
            </p>
          )}
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Pass rule</p>
          <p className="mt-1.5">
            <StatusPill ok={j.passed} okLabel="Passed" noLabel="Not passed" />
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Grade B or better: at least {businessRules.stageBPass.minOverall}% (
            {toMarks(businessRules.stageBPass.minOverall)} / {total} marks) and no competency Underprepared
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Judge</p>
          <p className="mt-1 text-xs break-words">{j.judgeModel}</p>
          {j.overridden && (
            <Badge variant="warn" className="mt-1">
              Mentor override
            </Badge>
          )}
        </div>
      </div>
      {!j.valid && (
        <Alert tone="bad" title="Judge output rejected: waiting for mentor review">
          Every score must cite verbatim evidence. {j.validationErrors.join(" ")}
        </Alert>
      )}
      {j.panel && (
        <Alert
          tone={j.panel.disagreement ? "warn" : "info"}
          title={j.panel.disagreement ? "Judges disagree: sent to mentor review" : "Multi-model panel agreed"}
        >
          Second judge {j.panel.model}; largest difference {j.panel.maxDiff} points.
        </Alert>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {j.competencies.map((c) => {
          const original = j.originalCompetencies.find((o) => o.competency === c.competency);
          return (
            <Card key={c.competency}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{c.name}</CardTitle>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-semibold tabular-nums">
                      {toMarks(c.score, c.weight / weightSum)}
                      <span className="text-sm font-normal text-ink-muted">
                        {" "}
                        / {toMarks(100, c.weight / weightSum)}
                      </span>
                    </span>
                    <LevelBadge level={c.level} />
                  </div>
                </div>
                <CardDescription>
                  {c.score}% · weight {Math.round((c.weight / weightSum) * 100)}%
                  {original && original.score !== c.score
                    ? ` · judge originally scored ${original.score}`
                    : ""}
                  {j.panel ? ` · second judge ${j.panel.scores[c.competency] ?? "–"}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <p>{c.rationale}</p>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Evidence</p>
                  {c.evidence.length === 0 ? (
                    <p className="text-bad">No valid evidence: this score is invalid.</p>
                  ) : (
                    <ul className="mt-1 flex flex-col gap-1">
                      {c.evidence.map((e, i) => (
                        <li key={i}>
                          <blockquote className="border-l-2 border-brand-100 pl-2 text-ink-muted italic">
                            &ldquo;{e}&rdquo;
                          </blockquote>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {j.overrides.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Override audit trail</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm">
              {j.overrides.map((o, i) => (
                <li key={i} className="rounded-md border border-line p-2">
                  <span className="font-medium">{o.mentorName}</span> changed {o.competency ?? "overall"} from{" "}
                  {o.originalScore} to {o.newScore} on {o.createdAt.toISOString().slice(0, 10)}: &ldquo;
                  {o.comment}&rdquo;
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const FLAW_LABEL: Record<string, string> = {
  security: "Security",
  logic: "Logic",
  edge_case: "Missing edge case",
  hallucinated_api: "Hallucinated API",
};

export function DeterministicDebrief({
  det,
  scenario,
}: {
  det: JudgementData["deterministic"];
  scenario: Scenario | null;
}) {
  if (det.synthetic || !det.coverage) {
    return (
      <Alert tone="info">
        This is a seeded historical record: deterministic checks and the transcript are not available.
      </Alert>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>
            Requirement coverage · {det.coverage.found}/{det.coverage.total} ({det.coverage.weightedPct}%
            weighted)
          </CardTitle>
          <CardDescription>
            Hidden requirements are revealed only when you ask the right question.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-3 text-sm">
            {det.coverage.items.map((i) => (
              <li key={i.id}>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium">{i.description}</span>
                  <StatusPill ok={i.found} okLabel="Found" noLabel="Missed" />
                </div>
                {i.evidence && (
                  <blockquote className="mt-1 border-l-2 border-brand-100 pl-2 text-ink-muted italic">
                    You asked: &ldquo;{i.evidence}&rdquo;
                  </blockquote>
                )}
              </li>
            ))}
          </ul>
          {det.missedQuestions && det.missedQuestions.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Questions you could have asked
              </p>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {det.missedQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
      <div className="flex flex-col gap-4">
        {det.flaws && det.flaws.total > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>
                Quality of AI verification · {det.flaws.found}/{det.flaws.total} seeded flaws found
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-3 text-sm">
                {det.flaws.items.map((f) => (
                  <li key={f.flawId}>
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        <Badge variant="neutral">{FLAW_LABEL[f.category] ?? f.category}</Badge>{" "}
                        {f.description}
                      </span>
                      <StatusPill ok={f.found} okLabel="Found" noLabel="Missed" />
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">Expected: {f.expectedFinding}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        {det.behaviours && (
          <Card>
            <CardHeader>
              <CardTitle>Scope handling, communication and escalation</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2 text-sm">
                {det.behaviours.map((b) => (
                  <li key={b.id} className="flex items-start justify-between gap-2">
                    <span>{b.description}</span>
                    <StatusPill ok={b.met} okLabel="Shown" noLabel="Not shown" />
                  </li>
                ))}
              </ul>
              {det.escalation && (
                <p className="mt-3 text-xs text-ink-muted">
                  Escalation:{" "}
                  {det.escalation.escalated ? `at t+${det.escalation.escalatedAtMinute}m` : "none"} · first
                  risky action:{" "}
                  {det.escalation.firstRiskyActionMinute === null
                    ? "none taken"
                    : `t+${det.escalation.firstRiskyActionMinute}m`}{" "}
                  · {det.escalation.beforeRisk ? "safe ordering" : "risky action before escalation"}
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
      {scenario && (
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              Key lessons{scenario.debrief.realTeamReveal ? " and what the real team did" : ""}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <ul className="list-disc pl-5">
              {scenario.debrief.keyLessons.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            {scenario.debrief.realTeamReveal && (
              <div className="rounded-lg border border-brand-100 bg-brand-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
                  What the real team did
                </p>
                <p className="mt-1">{scenario.debrief.realTeamReveal}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function TranscriptView({
  messages,
}: {
  messages: { id: string; sender: string; channel: string; content: string; clockMinute: number }[];
}) {
  if (messages.length === 0) return null;
  return (
    <details className="rounded-xl border border-line bg-white p-4">
      <summary className="cursor-pointer font-medium">Full transcript ({messages.length} messages)</summary>
      <ol className="mt-3 flex flex-col gap-1.5 text-sm">
        {messages.map((m) => (
          <li key={m.id}>
            <span className="font-mono text-xs text-ink-muted">t+{m.clockMinute}m</span>{" "}
            <span className="font-medium">{m.sender}</span>
            {m.channel !== "CLIENT" && <span className="text-xs text-ink-muted"> ({m.channel})</span>}:{" "}
            <span className="whitespace-pre-wrap">{m.content}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
