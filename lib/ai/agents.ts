/**
 * Simulator agents. Each has a system prompt (versioned file) for real providers and a deterministic,
 * scenario-aware mock. The client agent is only ever told the requirements the fresher has unlocked,
 * so a real LLM cannot leak a hidden requirement it never saw.
 */
import type { HiddenRequirement, Scenario } from "@/lib/scenarios/schema";
import { matchesKeywords } from "@/lib/scenarios/engine";
import { getLLM, type ChatMessage, type LLM } from "./llm";
import { renderPrompt } from "./prompts";

export interface ClientTurnInput {
  scenario: Scenario;
  /** Prior client-channel conversation (fresher = user, client = assistant). */
  history: ChatMessage[];
  fresherText: string;
  newReveals: HiddenRequirement[];
  revealedBefore: HiddenRequirement[];
  /** Client lines for expected behaviours the fresher just showed (e.g. asked to prioritise). */
  behaviourResponses: string[];
  turn: number;
  userId?: string;
}

export function mockClientReply(input: ClientTurnInput): string {
  const parts = [...input.newReveals.map((r) => r.revealText), ...input.behaviourResponses];
  if (parts.length > 0) return parts.join(" ");
  const pool = input.scenario.persona.fallbackReplies;
  return pool[input.turn % pool.length]!;
}

export async function clientReply(input: ClientTurnInput, llm: LLM = getLLM()) {
  const p = input.scenario.persona;
  const list = (rs: HiddenRequirement[]) =>
    rs.length ? rs.map((r) => `- ${r.revealText}`).join("\n") : "- (none)";
  const { text: system } = renderPrompt("client-agent", {
    name: p.name,
    role: p.role,
    company: p.company,
    industry: p.industry,
    style: p.communicationStyle,
    register: p.languageRegister,
    responsive: p.responsive ? "yes" : "no",
    cooperative: p.cooperative ? "yes" : "no",
    brief: input.scenario.brief,
    revealedBefore: list(input.revealedBefore),
    revealedNow: list(input.newReveals),
    behaviourHint: input.behaviourResponses.length
      ? `Respond in this spirit: ${input.behaviourResponses.join(" ")}`
      : "No special reaction.",
  });
  return llm.text({
    task: "client-agent",
    system,
    messages: [...input.history, { role: "user", content: input.fresherText }],
    mock: () => mockClientReply(input),
    userId: input.userId,
  });
}

/** Client lines for keyword behaviours that this message newly demonstrates. */
export function behaviourResponsesFor(
  scenario: Scenario,
  fresherText: string,
  previousFresherTexts: string[],
): string[] {
  return scenario.expectedBehaviours
    .filter((b) => b.clientResponse && b.detection.type === "keywords")
    .filter((b) => {
      const kws = (b.detection as { keywords: string[] }).keywords;
      return matchesKeywords(fresherText, kws) && !previousFresherTexts.some((t) => matchesKeywords(t, kws));
    })
    .map((b) => b.clientResponse!);
}

const PM_MOCK = [
  "Thanks. Keep the client updated, and confirm anything you agree in writing.",
  "Noted. What's your next step, and is anything blocking you?",
  "OK. Make sure you've asked the client everything you need before estimating.",
  "Good. Flag any risk to me early rather than late.",
];

export async function pmReply(
  args: {
    scenario: Scenario;
    clock: number;
    revealed: string[];
    events: string[];
    history: ChatMessage[];
    text: string;
    turn: number;
    userId?: string;
  },
  llm: LLM = getLLM(),
) {
  const { text: system } = renderPrompt("pm-agent", {
    title: args.scenario.title,
    client: `${args.scenario.persona.name}, ${args.scenario.persona.company}`,
    clock: args.clock,
    duration: args.scenario.durationMinutes,
    revealed: args.revealed.length ? args.revealed.join("; ") : "none yet",
    events: args.events.length ? args.events.join("; ") : "none",
  });
  return llm.text({
    task: "pm-agent",
    system,
    messages: [...args.history, { role: "user", content: args.text }],
    mock: () =>
      /status|summary|update/i.test(args.text)
        ? "Thanks for the update. Send the client a short written summary too, so we're all aligned."
        : PM_MOCK[args.turn % PM_MOCK.length]!,
    userId: args.userId,
  });
}

const REVIEWER_MOCK = [
  "Why do you think that is the root cause? What evidence do you have?",
  "What could go wrong if you do that, and how would you notice?",
  "How will you verify it before anything reaches the client?",
  "If you're wrong, what's your rollback plan?",
];

export function mockReviewerReply(text: string, isEscalation: boolean, turn: number): string {
  if (isEscalation) {
    return "Thanks for escalating before touching anything live, that's the right call. What evidence do you have so far, and how will you reproduce and verify the fix in the test environment first?";
  }
  if (/test|verify|reproduc/i.test(text))
    return "Good that you're verifying. What result would convince you the fix is right, and what's the rollback plan if it isn't?";
  return REVIEWER_MOCK[turn % REVIEWER_MOCK.length]!;
}

export async function reviewerReply(
  args: {
    scenario: Scenario;
    progress: string;
    history: ChatMessage[];
    text: string;
    isEscalation: boolean;
    turn: number;
    userId?: string;
  },
  llm: LLM = getLLM(),
) {
  const { text: system } = renderPrompt("reviewer-agent", {
    title: args.scenario.title,
    progress: args.progress,
  });
  return llm.text({
    task: "reviewer-agent",
    system,
    messages: [
      ...args.history,
      { role: "user", content: args.isEscalation ? `ESCALATION: ${args.text}` : args.text },
    ],
    mock: () => mockReviewerReply(args.text, args.isEscalation, args.turn),
    userId: args.userId,
  });
}

export function mockAssistantReply(scenario: Scenario, text: string): string {
  const hint = scenario.assistantHints.find((h) => matchesKeywords(text, h.keywords));
  if (hint) return hint.reply;
  return "Here's how I'd approach it: list the facts you know, form two or three hypotheses, and test each one in a safe environment before changing anything real. Tell me more about the symptoms and I can suggest likely causes.";
}

export async function assistantReply(
  args: { scenario: Scenario; context: string; history: ChatMessage[]; text: string; userId?: string },
  llm: LLM = getLLM(),
) {
  const { text: system } = renderPrompt("assistant-agent", { context: args.context });
  return llm.text({
    task: "assistant-agent",
    system,
    messages: [...args.history, { role: "user", content: args.text }],
    mock: () => mockAssistantReply(args.scenario, args.text),
    userId: args.userId,
  });
}
