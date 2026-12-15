import { z } from "zod";
import { businessRules, RUBRIC_LEVELS } from "@/lib/domain/config";
import { finalise, scoreToLevel, type CompetencyResult } from "@/lib/domain/grading";
import { normalise } from "@/lib/scenarios/engine";
import { tokenize } from "../embeddings";
import { getLLM, type LLM } from "../llm";
import { renderPrompt } from "../prompts";

export interface VivaChunk {
  id: string;
  topic: string;
  title: string;
  content: string;
  meta: { questions: string[]; keyTerms: string[]; followUp: string };
}

export interface VivaTurn {
  id: string;
  topic: string;
  question: string;
  chunkIds: string[];
  isFollowUp: boolean;
  answer?: string;
  score?: number;
  rationale?: string;
  evidence?: string[];
}

const questionSchema = z.object({ question: z.string().min(10) });

export async function generateVivaQuestion(
  args: { chunk: VivaChunk; previous: string[]; followUpOf?: VivaTurn; attempt: number; userId?: string },
  llm: LLM = getLLM(),
) {
  const { chunk, followUpOf } = args;
  const { text } = renderPrompt("viva-question", {
    topic: chunk.topic,
    material: `${chunk.title}\n${chunk.content}`,
    previous: args.previous.length ? args.previous.join(" | ") : "none",
    followUpInstruction: followUpOf
      ? `This is a FOLLOW-UP. The candidate's previous answer was weak: "${followUpOf.answer ?? ""}". Ask a simpler, more concrete question that probes the gap.`
      : "",
  });
  const res = await llm.object({
    task: "viva-question",
    system: "You write concise, open oral-exam questions.",
    prompt: text,
    schema: questionSchema,
    temperature: 0.8,
    userId: args.userId,
    mock: () => ({
      question: followUpOf
        ? `Let's go one step deeper on ${chunk.title.toLowerCase()}: ${chunk.meta.followUp}`
        : chunk.meta.questions[args.attempt % chunk.meta.questions.length]!,
    }),
  });
  return res.value.question;
}

export const answerEvalSchema = z.object({
  score: z.number().min(0).max(100),
  level: z.enum(RUBRIC_LEVELS),
  rationale: z.string(),
  evidence: z.array(z.string()).min(1).max(2),
});

/** Deterministic answer scoring: coverage of the chunk's key terms, penalising very short answers. */
export function mockEvaluateAnswer(chunk: VivaChunk, answer: string) {
  const words = answer.trim().split(/\s+/).filter(Boolean);
  const tokens = new Set(tokenize(answer));
  const terms = chunk.meta.keyTerms;
  const hits = terms.filter((t) => tokenize(t).every((p) => tokens.has(p)));
  const needed = Math.max(1, Math.ceil(terms.length * 0.5));
  let score = Math.round(35 + 65 * Math.min(1, hits.length / needed));
  if (words.length < 8) score = Math.min(score, 40);
  const sentence = answer.trim().split(/(?<=[.!?])\s+/)[0] ?? answer.trim();
  return {
    score,
    level: scoreToLevel(score),
    rationale: hits.length
      ? `Covered: ${hits.join(", ")}.${hits.length < terms.length ? ` Missing: ${terms.filter((t) => !hits.includes(t)).join(", ")}.` : ""}`
      : `None of the key ideas were explained (${terms.join(", ")}).`,
    evidence: [sentence.slice(0, 200) || "(empty answer)"],
  };
}

export async function evaluateVivaAnswer(
  args: { chunk: VivaChunk; question: string; answer: string; userId?: string },
  llm: LLM = getLLM(),
) {
  const { text } = renderPrompt("viva-evaluate", {
    topic: args.chunk.topic,
    question: args.question,
    material: args.chunk.content,
    answer: args.answer,
  });
  const res = await llm.object({
    task: "viva-evaluate",
    system: "You are a fair, evidence-based oral examiner. Output only JSON.",
    prompt: text,
    schema: answerEvalSchema,
    temperature: 0,
    userId: args.userId,
    cache: true,
    mock: () => mockEvaluateAnswer(args.chunk, args.answer),
  });
  // Evidence must be a verbatim quote from the answer; otherwise fall back to the answer itself.
  const corpus = normalise(args.answer);
  const evidence = res.value.evidence.filter((e) => corpus.includes(normalise(e)));
  return {
    ...res.value,
    evidence: evidence.length ? evidence : [args.answer.slice(0, 200)],
    model: res.model,
  };
}

/** Decide whether the examiner asks an adaptive follow-up on the same topic. */
export function needsFollowUp(turns: VivaTurn[], last: VivaTurn): boolean {
  const followUps = turns.filter((t) => t.topic === last.topic && t.isFollowUp).length;
  return (
    (last.score ?? 100) < businessRules.viva.followUpBelowScore &&
    followUps < businessRules.viva.maxFollowUpsPerTopic
  );
}

/** Final viva result: one competency per topic (follow-ups weigh 60% when asked). */
export function scoreViva(turns: VivaTurn[]) {
  const topics = businessRules.viva.topics;
  const competencies: CompetencyResult[] = topics.map((topic) => {
    const main = turns.find((t) => t.topic === topic && !t.isFollowUp && t.score !== undefined);
    const follow = turns.find((t) => t.topic === topic && t.isFollowUp && t.score !== undefined);
    const score = main ? (follow ? 0.4 * main.score! + 0.6 * follow.score! : main.score!) : 0;
    return {
      competency: topic.toLowerCase().replace(/\s+/g, "_"),
      name: topic,
      weight: 1,
      score: Math.round(score),
      level: scoreToLevel(score),
      evidence: [...(main?.evidence ?? []), ...(follow?.evidence ?? [])].slice(0, 3),
      rationale:
        [main?.rationale, follow ? `Follow-up: ${follow.rationale}` : undefined].filter(Boolean).join(" ") ||
        "Not answered.",
    };
  });
  return finalise(competencies, businessRules.vivaPass);
}
