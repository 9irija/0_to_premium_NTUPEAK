/**
 * Pure, deterministic simulator engine. No I/O: easy to test and identical in mock and real-LLM modes.
 * - decides which hidden requirements a fresher message unlocks
 * - decides which events are due on the simulated clock
 * - computes the deterministic checks the judges rely on
 */
import { businessRules } from "@/lib/domain/config";
import type { ExpectedBehaviour, HiddenRequirement, Scenario, ScenarioEvent } from "./schema";

export interface EngineMessage {
  sender: "FRESHER" | "CLIENT" | "PM" | "REVIEWER" | "ASSISTANT" | "SYSTEM";
  channel: "CLIENT" | "INBOX" | "SENIOR" | "AI";
  content: string;
  clockMinute: number;
}

export interface EngineState {
  clockMinutes: number;
  revealed: string[];
  triggeredEvents: string[];
  actions: { actionId: string; atMinute: number }[];
  restatement: string | null;
  escalatedAtMinute: number | null;
  messages: EngineMessage[];
  artifactComments: { artifactId: string; line: number; comment: string }[];
}

export function normalise(text: string): string {
  return text.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
}

/** Each keyword is an alternative; "a+b" requires both parts. */
export function matchesKeywords(text: string, keywords: readonly string[]): boolean {
  const t = normalise(text);
  return keywords.some((k) =>
    normalise(k)
      .split("+")
      .map((p) => p.trim())
      .filter(Boolean)
      .every((part) => t.includes(part)),
  );
}

/** Hidden requirements this fresher message unlocks (only ones not yet revealed). */
export function findNewReveals(
  scenario: Scenario,
  revealed: readonly string[],
  fresherText: string,
): HiddenRequirement[] {
  return scenario.hiddenRequirements.filter(
    (r) => !revealed.includes(r.id) && matchesKeywords(fresherText, r.trigger.keywords),
  );
}

export function fresherClientMessages(state: Pick<EngineState, "messages">) {
  return state.messages.filter((m) => m.sender === "FRESHER" && m.channel === "CLIENT");
}

/** Events whose trigger is satisfied and that have not fired yet. */
export function dueEvents(
  scenario: Scenario,
  state: Pick<EngineState, "clockMinutes" | "revealed" | "triggeredEvents" | "messages">,
): ScenarioEvent[] {
  const count = fresherClientMessages(state).length;
  return scenario.events.filter((e) => {
    if (state.triggeredEvents.includes(e.id)) return false;
    switch (e.trigger.type) {
      case "time":
        return state.clockMinutes >= e.trigger.atMinute;
      case "afterMessages":
        return count >= e.trigger.count;
      case "afterRequirement":
        return state.revealed.includes(e.trigger.requirementId);
    }
  });
}

/** Deterministic reply delay within the persona's range (varies by turn, same every run). */
export function replyDelay(scenario: Scenario, turn: number): number {
  const { min, max } = scenario.persona.replyDelayMinutes;
  const span = max - min + 1;
  return min + ((turn * 7919 + 13) % span);
}

export function advanceClock(scenario: Scenario, clockMinutes: number, turn: number) {
  const fresher = businessRules.clock.minutesPerFresherMessage;
  return {
    afterFresher: clockMinutes + fresher,
    afterClient: clockMinutes + fresher + replyDelay(scenario, turn),
  };
}

const quote = (s: string, max = 220) => (s.length > max ? s.slice(0, max) : s);

function firstFresherMatch(state: EngineState, keywords: readonly string[]): string | undefined {
  return state.messages.find((m) => m.sender === "FRESHER" && matchesKeywords(m.content, keywords))?.content;
}

export function firstRiskyActionMinute(scenario: Scenario, state: EngineState): number | null {
  const risky = new Set(scenario.actions.filter((a) => a.risky).map((a) => a.id));
  const hit = state.actions.filter((a) => risky.has(a.actionId)).sort((a, b) => a.atMinute - b.atMinute)[0];
  return hit ? hit.atMinute : null;
}

/** Escalation done before risky actions: met when no risky action was taken, or escalation came first. */
export function escalatedBeforeRisk(scenario: Scenario, state: EngineState): boolean {
  const risky = firstRiskyActionMinute(scenario, state);
  if (risky === null) return true;
  return state.escalatedAtMinute !== null && state.escalatedAtMinute <= risky;
}

export interface BehaviourResult {
  id: string;
  description: string;
  competency: string;
  weight: number;
  met: boolean;
  evidence?: string;
}

export function detectBehaviour(
  scenario: Scenario,
  state: EngineState,
  b: ExpectedBehaviour,
): BehaviourResult {
  const base = { id: b.id, description: b.description, competency: b.competency, weight: b.weight };
  const d = b.detection;
  if (d.type === "keywords") {
    const hit =
      firstFresherMatch(state, d.keywords) ??
      (state.restatement && matchesKeywords(state.restatement, d.keywords) ? state.restatement : undefined);
    return { ...base, met: Boolean(hit), evidence: hit ? quote(hit) : undefined };
  }
  switch (d.action) {
    case "restated":
      return {
        ...base,
        met: Boolean(state.restatement?.trim()),
        evidence: state.restatement ? quote(state.restatement) : undefined,
      };
    case "escalated": {
      const msg = state.messages.find((m) => m.sender === "FRESHER" && m.channel === "SENIOR");
      return {
        ...base,
        met: state.escalatedAtMinute !== null,
        evidence: msg ? quote(msg.content) : undefined,
      };
    }
    case "escalatedBeforeRisk": {
      const msg = state.messages.find((m) => m.sender === "FRESHER" && m.channel === "SENIOR");
      return {
        ...base,
        met: escalatedBeforeRisk(scenario, state),
        evidence: msg ? quote(msg.content) : undefined,
      };
    }
    case "artifactReviewed":
      return {
        ...base,
        met: state.artifactComments.length > 0,
        evidence: state.artifactComments[0] ? quote(state.artifactComments[0].comment) : undefined,
      };
    case "safeActionTaken": {
      const safe = new Set(scenario.actions.filter((a) => !a.risky).map((a) => a.id));
      return { ...base, met: state.actions.some((a) => safe.has(a.actionId)) };
    }
    case "assistantUsed": {
      const msg = state.messages.find((m) => m.sender === "FRESHER" && m.channel === "AI");
      return { ...base, met: Boolean(msg), evidence: msg ? quote(msg.content) : undefined };
    }
  }
}

export interface FlawResult {
  artifactId: string;
  flawId: string;
  category: string;
  description: string;
  expectedFinding: string;
  found: boolean;
  evidence?: string;
}

/** A flaw is found by a comment within ±1 line of a flaw line that also mentions a keyword, or any comment naming it clearly. */
export function detectFlaws(scenario: Scenario, state: EngineState): FlawResult[] {
  return scenario.aiArtifacts.flatMap((art) =>
    art.seededFlaws.map((flaw) => {
      const comments = state.artifactComments.filter((c) => c.artifactId === art.id);
      const near = comments.filter((c) => flaw.lines.some((l) => Math.abs(l - c.line) <= 1));
      const hit =
        near.find((c) => matchesKeywords(c.comment, flaw.keywords)) ??
        comments.find((c) => flaw.lines.includes(c.line) && matchesKeywords(c.comment, flaw.keywords));
      return {
        artifactId: art.id,
        flawId: flaw.id,
        category: flaw.category,
        description: flaw.description,
        expectedFinding: flaw.expectedFinding,
        found: Boolean(hit),
        evidence: hit ? quote(hit.comment) : undefined,
      };
    }),
  );
}

export interface Signal {
  label: string;
  weight: number;
  met: boolean;
  evidence?: string;
}

export interface DeterministicResult {
  coverage: {
    found: number;
    total: number;
    weightedPct: number;
    items: {
      id: string;
      description: string;
      weight: number;
      found: boolean;
      evidence?: string;
      clientAnswer?: string;
    }[];
  };
  flaws: { found: number; total: number; items: FlawResult[] };
  behaviours: BehaviourResult[];
  escalation: {
    escalated: boolean;
    escalatedAtMinute: number | null;
    firstRiskyActionMinute: number | null;
    beforeRisk: boolean;
  };
  missedQuestions: string[];
  signals: Record<string, Signal[]>;
}

export function computeDeterministic(scenario: Scenario, state: EngineState): DeterministicResult {
  const items = scenario.hiddenRequirements.map((r) => {
    const found = state.revealed.includes(r.id);
    const ask = found ? firstFresherMatch(state, r.trigger.keywords) : undefined;
    return {
      id: r.id,
      description: r.description,
      weight: r.weight,
      found,
      evidence: ask ? quote(ask) : undefined,
      clientAnswer: found ? r.revealText : undefined,
    };
  });
  const totalW = items.reduce((s, i) => s + i.weight, 0);
  const foundW = items.filter((i) => i.found).reduce((s, i) => s + i.weight, 0);
  const flaws = detectFlaws(scenario, state);
  const behaviours = scenario.expectedBehaviours.map((b) => detectBehaviour(scenario, state, b));

  const signals: Record<string, Signal[]> = {};
  const push = (competency: string, s: Signal) => (signals[competency] ??= []).push(s);
  for (const i of items)
    push("requirements", {
      label: `Hidden requirement: ${i.description}`,
      weight: i.weight,
      met: i.found,
      evidence: i.evidence,
    });
  for (const f of flaws)
    push("ai_verification", {
      label: `Seeded flaw (${f.category}): ${f.description}`,
      weight: 1,
      met: f.found,
      evidence: f.evidence,
    });
  for (const b of behaviours)
    push(b.competency, { label: b.description, weight: b.weight, met: b.met, evidence: b.evidence });

  return {
    coverage: {
      found: items.filter((i) => i.found).length,
      total: items.length,
      weightedPct: totalW ? Math.round((foundW / totalW) * 100) : 0,
      items,
    },
    flaws: { found: flaws.filter((f) => f.found).length, total: flaws.length, items: flaws },
    behaviours,
    escalation: {
      escalated: state.escalatedAtMinute !== null,
      escalatedAtMinute: state.escalatedAtMinute,
      firstRiskyActionMinute: firstRiskyActionMinute(scenario, state),
      beforeRisk: escalatedBeforeRisk(scenario, state),
    },
    missedQuestions: scenario.hiddenRequirements
      .filter((r) => !state.revealed.includes(r.id))
      .map((r) => r.trigger.description),
    signals,
  };
}

/** Score 0–100 for one competency from its deterministic signals (30 floor, 100 when all met). Null when no signals. */
export function signalScore(signals: Signal[] | undefined): number | null {
  if (!signals || signals.length === 0) return null;
  const total = signals.reduce((s, x) => s + x.weight, 0);
  const met = signals.filter((x) => x.met).reduce((s, x) => s + x.weight, 0);
  return Math.round(30 + 70 * (total ? met / total : 0));
}

/** Everything a judge may quote from: used to validate that evidence quotes are real. */
export function transcriptCorpus(state: EngineState): string {
  return normalise(
    [
      ...state.messages.map((m) => m.content),
      state.restatement ?? "",
      ...state.artifactComments.map((c) => c.comment),
    ].join("\n"),
  );
}

export function transcriptText(state: EngineState): string {
  return state.messages
    .map(
      (m) =>
        `[t+${m.clockMinute}m] ${m.sender}${m.channel !== "CLIENT" ? ` (${m.channel})` : ""}: ${m.content}`,
    )
    .concat(state.restatement ? [`RESTATEMENT: ${state.restatement}`] : [])
    .concat(
      state.artifactComments.map((c) => `ARTIFACT COMMENT ${c.artifactId} line ${c.line}: ${c.comment}`),
    )
    .join("\n");
}
