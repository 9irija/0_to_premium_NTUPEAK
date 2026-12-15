import { z } from "zod";
import { businessRules } from "@/lib/domain/config";
import { tokenize } from "../embeddings";
import { getLLM, type LLM } from "../llm";
import { renderPrompt } from "../prompts";

export interface ExplainMaterialItem {
  focus: string;
  /** The exact line or decision being asked about. */
  reference: string;
  /** Text the fresher could paste from (AI output): used for the pasted-answer check. */
  aiText: string;
}

export interface ExplainQuestion {
  id: string;
  focus: string;
  question: string;
  reference: string;
  aiText: string;
  answer?: string;
  verdict?: "understood" | "pasted" | "shallow" | "not_understood";
  reason?: string;
}

const questionsSchema = z.object({
  questions: z
    .array(z.object({ focus: z.string(), question: z.string() }))
    .min(1)
    .max(3),
});

export function mockExplainQuestions(items: ExplainMaterialItem[]) {
  return {
    questions: items.slice(0, 3).map((i) => ({
      focus: i.focus,
      question: `About "${i.reference.trim().slice(0, 160)}": in your own words, why does this matter, what would break without your change, and how did you confirm it?`,
    })),
  };
}

export async function generateExplainQuestions(
  items: ExplainMaterialItem[],
  userId?: string,
  llm: LLM = getLLM(),
): Promise<ExplainQuestion[]> {
  const chosen = items.slice(0, 3);
  const { text } = renderPrompt("explain-questions", {
    count: chosen.length,
    material: chosen
      .map((i, n) => `${n + 1}. [${i.focus}] ${i.reference}\nAI output context: ${i.aiText.slice(0, 600)}`)
      .join("\n\n"),
  });
  const res = await llm.object({
    task: "explain-questions",
    system: "You write specific explain-it questions. Output only JSON.",
    prompt: text,
    schema: questionsSchema,
    userId,
    cache: true,
    mock: () => mockExplainQuestions(chosen),
  });
  return chosen.map((item, n) => ({
    id: `q${n + 1}`,
    focus: item.focus,
    question: res.value.questions[n]?.question ?? mockExplainQuestions([item]).questions[0]!.question,
    reference: item.reference,
    aiText: item.aiText,
  }));
}

function shingles(text: string, size = 5): Set<string> {
  const t = tokenize(text);
  const out = new Set<string>();
  for (let i = 0; i + size <= t.length; i++) out.add(t.slice(i, i + size).join(" "));
  return out;
}

/** Fraction of the answer's 5-word shingles that also appear in the source text. */
export function pastedOverlap(answer: string, source: string): number {
  const a = shingles(answer);
  if (a.size === 0) return 0;
  const s = shingles(source);
  let shared = 0;
  for (const x of a) if (s.has(x)) shared++;
  return shared / a.size;
}

/** Deterministic checks applied in every mode: pasted from AI output/question, or too short to show understanding. */
export function deterministicVerdict(
  q: ExplainQuestion,
  answer: string,
): { verdict: ExplainQuestion["verdict"]; reason: string } | null {
  const rules = businessRules.judging;
  const overlap = Math.max(pastedOverlap(answer, q.aiText), pastedOverlap(answer, q.question));
  if (overlap >= rules.pastedOverlapThreshold)
    return {
      verdict: "pasted",
      reason: `${Math.round(overlap * 100)}% of the answer matches the AI output or question word-for-word.`,
    };
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  if (words < rules.explainMinWords)
    return {
      verdict: "shallow",
      reason: `Only ${words} words: not enough to show understanding (minimum ${rules.explainMinWords}).`,
    };
  return null;
}

const evalSchema = z.object({ understood: z.boolean(), reason: z.string() });

export async function evaluateExplainAnswer(
  q: ExplainQuestion,
  answer: string,
  userId?: string,
  llm: LLM = getLLM(),
) {
  const det = deterministicVerdict(q, answer);
  if (det) return det;
  const { text } = renderPrompt("explain-evaluate", { question: q.question, reference: q.reference, answer });
  const refTerms = new Set(tokenize(`${q.reference} ${q.focus}`).filter((t) => t.length > 3));
  const res = await llm.object({
    task: "explain-evaluate",
    system: "You judge understanding. Output only JSON.",
    prompt: text,
    schema: evalSchema,
    userId,
    cache: true,
    temperature: 0,
    mock: () => {
      const shared = tokenize(answer).filter((t) => refTerms.has(t));
      const reasoning = /because|so that|otherwise|which means|would|prevent|risk|ensure|if /i.test(answer);
      return shared.length >= 1 && reasoning
        ? {
            understood: true,
            reason: "Explains the reasoning in their own words and refers to the specific line or decision.",
          }
        : {
            understood: false,
            reason: "Does not explain why: no reasoning tied to the specific line or decision.",
          };
    },
  });
  return res.value.understood
    ? { verdict: "understood" as const, reason: res.value.reason }
    : { verdict: "not_understood" as const, reason: res.value.reason };
}
