import type { Scenario } from "@/lib/scenarios/schema";
import { matchesKeywords } from "@/lib/scenarios/engine";
import type { LinhScript } from "./linh";

/**
 * Builds a believable simulator session for a seeded fresher straight from the scenario definition,
 * so every past session in the demo has a real transcript graded by the real engine and judges
 * (instead of a score with no conversation behind it).
 *
 * `quality` (0–1) decides how much of the expected work the fresher does: which hidden requirements
 * they ask about, which AI flaws they spot, whether they test safely, escalate and restate. Low
 * quality also adds the classic mistakes: saying yes before clarifying and taking the risky action.
 */
export function generateScript(scenario: Scenario, quality: number, date: string): LinhScript {
  const q = Math.max(0, Math.min(1, quality));
  const take = <T>(items: T[], share: number) => items.slice(0, Math.round(items.length * share));
  const kw = (k: string) => k.replace(/\+/g, " and ");
  const client: string[] = [];

  if (q < 0.45)
    client.push(
      `Hi ${firstName(scenario.persona.name)}, sure, no problem! I'll start on it right away and let you know when it's done.`,
    );
  else
    client.push(
      `Hi ${firstName(scenario.persona.name)}, thanks for the details. Before I start, I'd like to check a few things so we build the right thing.`,
    );

  // Hidden requirements: the right questions, phrased from the scenario's own trigger descriptions.
  for (const r of take(scenario.hiddenRequirements, q)) {
    let text = question(r.trigger.description);
    if (!matchesKeywords(text, r.trigger.keywords)) text += ` (I mean the ${kw(r.trigger.keywords[0]!)}.)`;
    client.push(text);
  }

  // Keyword behaviours (confirming in writing, asking for priorities, raising privacy...).
  const kwBehaviours = scenario.expectedBehaviours.filter((b) => b.detection.type === "keywords");
  for (const b of take(kwBehaviours, q * q)) {
    if (b.detection.type !== "keywords") continue;
    let text = PHRASES[b.id] ?? b.description;
    if (!matchesKeywords(text, b.detection.keywords)) text += ` (${kw(b.detection.keywords[0]!)})`;
    client.push(text);
  }
  if (q < 0.45) client.push("The AI already gave me a solution, it looks good, so it should be quick.");

  // AI artifact review: comment on the seeded flaws the fresher spots.
  const flaws = scenario.aiArtifacts.flatMap((a) => a.seededFlaws.map((f) => ({ a, f })));
  const comments: LinhScript["comments"] = take(flaws, q > 0.5 ? q : q / 2).map(({ a, f }) => {
    let text = f.expectedFinding;
    if (!matchesKeywords(text, f.keywords)) text += ` (${kw(f.keywords[0]!)})`;
    return [a.id, f.lines[0]!, text];
  });

  const safe = scenario.actions.find((a) => !a.risky);
  const risky = scenario.actions.find((a) => a.risky);
  const actions = [...(q >= 0.4 && safe ? [safe.id] : []), ...(q < 0.45 && risky ? [risky.id] : [])];
  const escalate = q >= 0.6;
  if (q < 0.45) client.push("All done on my side, it's ready for you now.");

  const reqs = take(scenario.hiddenRequirements, q).map((r) => r.description.toLowerCase());
  return {
    slug: scenario.slug,
    date,
    assistant:
      q >= 0.3 ? [`What should I check before trusting an AI-generated fix for: ${scenario.title}?`] : [],
    client,
    comments,
    actions,
    senior: escalate
      ? `Before anything goes live: I reviewed the AI output and found ${comments.length} issue(s). Can you check my plan before I touch production?`
      : undefined,
    restatement:
      q < 0.45
        ? "I'll do what you asked."
        : `To confirm my understanding: ${scenario.summary}${reqs.length ? ` Key points: ${reqs.join("; ")}.` : ""}`,
    pack: {
      understanding: q < 0.45 ? "The client wants it built." : scenario.summary,
      verification:
        q < 0.45
          ? "The AI wrote it and it compiled."
          : `Reviewed the AI output line by line (${comments.length} issue(s) found)${safe && actions.includes(safe.id) ? " and tested in the test environment" : ""}.`,
      changes:
        q < 0.45 ? "Used the AI output as it was." : "Fixed the issues found in review before delivery.",
      risks: q < 0.45 ? "None that I know of." : "Remaining risks noted for the reviewer.",
    },
  };
}

function firstName(name: string) {
  const parts = name.replace(/^(Dr|Mr|Ms|Mrs)\.?\s+/i, "").split(" ");
  return /^(Dr|Mr|Ms|Mrs)\.?$/i.test(name.split(" ")[0]!) ? name : parts[0]!;
}

/** Turn a rubric trigger such as "Ask which services can be booked" into a question to the client. */
function question(description: string): string {
  const s = description.replace(/^Ask\s+/i, "").replace(/\.$/, "");
  if (/^the client to /i.test(s))
    return `Could you ${s.replace(/^the client to /i, "")} for me? I want to do the most important part first.`;
  if (/^about /i.test(s)) return `Can you tell me ${s}?`;
  if (/^for /i.test(s)) return `Could you share ${s.replace(/^for /i, "")}?`;
  if (/^(how|what|which|who|when|whether|where)\b/i.test(s)) return `Can I check ${s}?`;
  return `Could you tell me more: ${s}?`;
}

/** Natural client-facing sentences for the expected behaviours used across the scenarios. */
const PHRASES: Record<string, string> = {
  "confirm-writing": "Let me confirm in writing what we agreed, and I'll email you a summary.",
  "ask-timeline": "When do you need this by? Is there a deadline or a priority I should know about?",
  "ask-deadline": "What time is your meeting, so I know the real deadline?",
  mvp: "I suggest we start with a first version covering the routine cases, then add the rest.",
  "privacy-raised": "One thing to flag: this touches customers' personal data, so privacy needs care.",
  privacy: "One thing to flag: this involves patient data, so privacy and data protection come first.",
  "scope-pdf": "I'd treat Excel as the must-have and PDF as a nice to have for later.",
  "security-raised": "There's a security point too: each manager should only access their own store.",
  "list-changes": "Here are the requests so far, so we have one list of changes.",
  "ask-prioritise": "Which is most important to you? If you can prioritise, I'll do that first.",
  "sync-separate": "I'd treat the accounting sync as a separate next phase, as a change request.",
  "dashboard-separate":
    "The slow dashboard is a separate issue; I'll look at it after the dashboard request is scoped.",
  "trade-off":
    "There's a trade-off: adding everything means later delivery, or we keep the date and do less.",
  "contract-check": "I checked the contract: this is outside the agreed scope, so it needs a change request.",
  "manage-expectations": "I'm investigating now and will update you within the hour with an ETA.",
  "targeted-resend": "Once it's fixed and approved, we resend only to the skipped patients, not everyone.",
  "scope-slow": "The slowness is a separate issue; one thing at a time, the broken report comes first.",
  "transparent-ai":
    "For transparency: the first draft was AI-generated, and I reviewed it line by line and tested it before sharing.",
  "owns-outcome": "This is my responsibility: I will follow up with you once it has been reviewed.",
};
