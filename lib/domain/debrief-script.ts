import type { CompetencyResult } from "./grading";

/** Minimal shapes so this stays a pure, client-safe function (no engine/schema imports). */
export interface SpokenDebriefInput {
  scenarioTitle: string;
  overallScore: number;
  grade: string;
  passed: boolean;
  valid: boolean;
  overridden: boolean;
  competencies: Pick<CompetencyResult, "name" | "score" | "level" | "rationale">[];
  coverage?: { found: number; total: number; items: { description: string; found: boolean }[] };
  flaws?: { found: number; total: number; items: { expectedFinding: string; found: boolean }[] };
  escalation?: { escalated: boolean; beforeRisk: boolean; firstRiskyActionMinute: number | null };
  missedQuestions?: string[];
  keyLessons?: string[];
  realTeamReveal?: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** Strip characters a speech engine reads out literally. */
const clean = (s: string) =>
  s
    .replace(/[“”"]/g, "")
    .replace(/[`*_#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const sentence = (s: string) => {
  const c = clean(s);
  return c && !/[.!?]$/.test(c) ? `${c}.` : c;
};

/**
 * Turn a judged session into a short spoken debrief, like a mentor talking it through.
 * Returned as paragraphs so the player can pause between sections.
 */
export function buildSpokenDebrief(d: SpokenDebriefInput): string[] {
  const parts: string[] = [];
  const result = d.passed ? "You passed this module." : "You did not pass this module yet.";
  parts.push(
    `Debrief for ${clean(d.scenarioTitle)}. Your overall score is ${Math.round(d.overallScore)}, grade ${d.grade.replace("+", " plus")}. ${result}` +
      (d.overridden ? " Your mentor has adjusted at least one score." : "") +
      (!d.valid
        ? " The judge output is waiting for mentor review, so treat these scores as provisional."
        : ""),
  );

  if (d.competencies.length) {
    const sorted = [...d.competencies].sort((a, b) => b.score - a.score);
    const best = sorted[0]!;
    const weakest = sorted[sorted.length - 1]!;
    parts.push(
      `Your strongest area was ${clean(best.name)}, at ${Math.round(best.score)}, ${best.level}. ${sentence(best.rationale)}`,
    );
    if (weakest !== best)
      parts.push(
        `Your area to work on is ${clean(weakest.name)}, at ${Math.round(weakest.score)}, ${weakest.level}. ${sentence(weakest.rationale)}`,
      );
  }

  if (d.coverage && d.coverage.total > 0) {
    const missed = d.coverage.items.filter((i) => !i.found).map((i) => clean(i.description));
    parts.push(
      `You uncovered ${d.coverage.found} of ${plural(d.coverage.total, "hidden requirement")}.` +
        (missed.length
          ? ` You missed: ${missed.map(sentence).join(" ")}`
          : " You found them all. Well done."),
    );
  }
  if (d.missedQuestions?.length)
    parts.push(`Questions you could have asked: ${d.missedQuestions.map(sentence).join(" ")}`);

  if (d.flaws && d.flaws.total > 0) {
    const missed = d.flaws.items.filter((f) => !f.found).map((f) => sentence(f.expectedFinding));
    parts.push(
      `In the AI output you caught ${d.flaws.found} of ${plural(d.flaws.total, "seeded flaw")}.` +
        (missed.length ? ` Still to catch: ${missed.join(" ")}` : ""),
    );
  }

  if (d.escalation) {
    const e = d.escalation;
    if (e.firstRiskyActionMinute !== null && !e.beforeRisk)
      parts.push(
        "You took a risky action before escalating. Next time, raise the risk with your senior first.",
      );
    else if (e.escalated) parts.push("Good judgement: you escalated before taking any risky action.");
  }

  if (d.keyLessons?.length) parts.push(`Key lessons. ${d.keyLessons.map(sentence).join(" ")}`);
  if (d.realTeamReveal) parts.push(`What the real team did. ${sentence(d.realTeamReveal)}`);
  return parts.filter(Boolean);
}
