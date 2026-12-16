import { z } from "zod";
import { businessRules, RUBRIC_LEVELS } from "@/lib/domain/config";
import { finalise, scoreToLevel, type CompetencyResult } from "@/lib/domain/grading";
import type { Scenario } from "@/lib/scenarios/schema";
import {
  computeDeterministic,
  normalise,
  signalScore,
  transcriptCorpus,
  transcriptText,
  type DeterministicResult,
  type EngineState,
} from "@/lib/scenarios/engine";
import { getLLM, getSecondaryJudge, type LLM } from "../llm";
import { renderPrompt } from "../prompts";

export const judgeOutputSchema = z.object({
  competencies: z.array(
    z.object({
      competency: z.string(),
      score: z.number().min(0).max(100),
      level: z.enum(RUBRIC_LEVELS),
      evidence: z.array(z.string()).min(1).max(3),
      rationale: z.string(),
    }),
  ),
});
export type JudgeOutput = z.infer<typeof judgeOutputSchema>;

/** True when the quote appears verbatim (whitespace/case-insensitive) in the corpus. */
export function isVerbatim(quote: string, corpus: string): boolean {
  const q = normalise(quote).replace(/^["“]|["”]$/g, "");
  return q.length >= 3 && corpus.includes(q);
}

/**
 * Validate a judge output: every rubric competency present, every score backed by at least one
 * verbatim evidence quote. Invalid quotes are dropped; a competency left with none is an error.
 */
export function validateJudgeOutput(output: JudgeOutput, scenario: Scenario, corpus: string) {
  const errors: string[] = [];
  const cleaned: JudgeOutput["competencies"] = [];
  for (const c of scenario.rubric.competencies) {
    const entry = output.competencies.find((o) => o.competency === c.id);
    if (!entry) {
      errors.push(`Missing competency "${c.id}"`);
      continue;
    }
    const evidence = entry.evidence.filter((e) => isVerbatim(e, corpus));
    if (evidence.length === 0)
      errors.push(`Competency "${c.id}" has no verbatim evidence quote (score ${entry.score} is invalid)`);
    cleaned.push({ ...entry, evidence });
  }
  return { valid: errors.length === 0, errors, competencies: cleaned };
}

function fresherQuotes(state: EngineState): string[] {
  return state.messages
    .filter((m) => m.sender === "FRESHER")
    .map((m) => (m.content.length > 220 ? m.content.slice(0, 220) : m.content));
}

/** Deterministic judge used in mock mode and as the fallback: scores from checks, quotes from the transcript. */
export function mockJudge(scenario: Scenario, state: EngineState, det: DeterministicResult): JudgeOutput {
  const fallbackQuotes = fresherQuotes(state);
  return {
    competencies: scenario.rubric.competencies.map((c) => {
      const signals = det.signals[c.id] ?? [];
      const score = signalScore(signals) ?? 60;
      const met = signals.filter((s) => s.met);
      const missed = signals.filter((s) => !s.met);
      const evidence = met
        .map((s) => s.evidence)
        .filter((e): e is string => Boolean(e))
        .slice(0, 3);
      if (evidence.length === 0 && fallbackQuotes[0]) evidence.push(fallbackQuotes[0]);
      if (evidence.length === 0) evidence.push("(no fresher contribution in transcript)");
      const rationale = signals.length
        ? `${met.length}/${signals.length} expected signals shown.${
            met.length
              ? ` Did: ${met
                  .slice(0, 2)
                  .map((s) => s.label)
                  .join("; ")}.`
              : ""
          }${
            missed.length
              ? ` Missed: ${missed
                  .slice(0, 2)
                  .map((s) => s.label)
                  .join("; ")}.`
              : ""
          }`
        : "No deterministic signal for this competency; neutral score.";
      return { competency: c.id, score, level: scoreToLevel(score), evidence, rationale };
    }),
  };
}

export interface JudgeResult {
  competencies: CompetencyResult[];
  overall: number;
  grade: string;
  passed: boolean;
  deterministic: DeterministicResult;
  model: string;
  promptId: string;
  valid: boolean;
  validationErrors: string[];
  panel: { model: string; scores: Record<string, number>; maxDiff: number; disagreement: boolean } | null;
}

async function runJudge(
  llm: LLM,
  scenario: Scenario,
  state: EngineState,
  det: DeterministicResult,
  userId?: string,
) {
  const corpus = transcriptCorpus(state);
  const rubric = scenario.rubric.competencies
    .map(
      (c) =>
        `- ${c.id} (${c.name}, weight ${c.weight}): Underprepared: ${c.levels.underprepared} | Developing: ${c.levels.developing} | Proficient: ${c.levels.proficient} | Exemplary: ${c.levels.exemplary}`,
    )
    .join("\n");
  const facts = JSON.stringify(
    {
      hiddenRequirementCoverage: `${det.coverage.found}/${det.coverage.total} (${det.coverage.weightedPct}% weighted)`,
      requirements: det.coverage.items.map((i) => ({ id: i.id, found: i.found })),
      seededFlawsFound: det.flaws.items.map((f) => ({
        flaw: f.flawId,
        category: f.category,
        found: f.found,
      })),
      expectedBehaviours: det.behaviours.map((b) => ({
        behaviour: b.description,
        competency: b.competency,
        shown: b.met,
      })),
      escalation: det.escalation,
    },
    null,
    1,
  );
  const prompt = renderPrompt("judge-simulator", {
    title: scenario.title,
    module: scenario.module,
    summary: scenario.summary,
    rubric,
    facts,
    transcript: transcriptText(state),
    competencyIds: scenario.rubric.competencies.map((c) => c.id).join(", "),
  });
  const ask = (extra = "") =>
    llm.object({
      task: "judge-simulator",
      system: "You are a rigorous, evidence-based assessor. Output only the requested JSON.",
      prompt: prompt.text + extra,
      schema: judgeOutputSchema,
      mock: () => mockJudge(scenario, state, det),
      userId,
      cache: true,
      temperature: 0,
    });
  const started = Date.now();
  let res = await ask();
  let check = validateJudgeOutput(res.value, scenario, corpus);
  // Retry only when there is time left inside the host's request limit.
  if (!check.valid && !llm.isMock && !res.fallback && Date.now() - started < 15_000) {
    // One retry telling the model exactly what was wrong.
    res = await ask(
      `\n\nYOUR PREVIOUS ANSWER WAS REJECTED:\n- ${check.errors.join("\n- ")}\nCopy evidence quotes exactly from the transcript.`,
    );
    check = validateJudgeOutput(res.value, scenario, corpus);
  }
  return { model: res.model, promptId: prompt.id, check };
}

/** Blend LLM scores with deterministic signal scores where checks exist. */
function blend(
  scenario: Scenario,
  det: DeterministicResult,
  comps: JudgeOutput["competencies"],
  llmIsMock: boolean,
): CompetencyResult[] {
  const w = llmIsMock ? 1 : businessRules.judging.deterministicBlendWeight;
  return scenario.rubric.competencies.map((c) => {
    const entry = comps.find((o) => o.competency === c.id);
    const detScore = signalScore(det.signals[c.id]);
    const llmScore = entry?.score ?? detScore ?? 0;
    const score = detScore === null ? llmScore : Math.round(w * detScore + (1 - w) * llmScore);
    return {
      competency: c.id,
      name: c.name,
      weight: c.weight,
      score,
      level: scoreToLevel(score),
      evidence: entry?.evidence ?? [],
      rationale: entry?.rationale ?? "No judge output for this competency.",
    };
  });
}

/** Full judging pipeline for a finished simulator session. */
export async function judgeSession(
  scenario: Scenario,
  state: EngineState,
  opts: { userId?: string; llm?: LLM; secondary?: LLM | null } = {},
): Promise<JudgeResult> {
  const llm = opts.llm ?? getLLM();
  const det = computeDeterministic(scenario, state);
  const primary = await runJudge(llm, scenario, state, det, opts.userId);
  const usedMock = llm.isMock || primary.model.startsWith("mock");
  const blended = blend(scenario, det, primary.check.competencies, usedMock);
  const final = finalise(blended, businessRules.stageBPass);

  let panel: JudgeResult["panel"] = null;
  const secondary = opts.secondary === undefined ? getSecondaryJudge() : opts.secondary;
  if (secondary) {
    const second = await runJudge(secondary, scenario, state, det, opts.userId);
    const secondBlended = blend(
      scenario,
      det,
      second.check.competencies,
      secondary.isMock || second.model.startsWith("mock"),
    );
    const scores = Object.fromEntries(secondBlended.map((c) => [c.competency, c.score]));
    const maxDiff = Math.max(
      0,
      ...final.competencies.map((c) => Math.abs(c.score - (scores[c.competency] ?? c.score))),
    );
    panel = {
      model: second.model,
      scores,
      maxDiff,
      disagreement: maxDiff > businessRules.judging.panelDisagreementThreshold,
    };
  }

  return {
    competencies: final.competencies,
    overall: final.overall,
    grade: final.grade,
    passed: final.passed && primary.check.valid,
    deterministic: det,
    model: primary.model,
    promptId: primary.promptId,
    valid: primary.check.valid,
    validationErrors: primary.check.errors,
    panel,
  };
}
