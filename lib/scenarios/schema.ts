import { z } from "zod";

/**
 * Keyword triggers. Each entry is an alternative; "a+b" means both "a" and "b" must appear.
 * Matching is case-insensitive on the fresher's own messages.
 */
export const keywordTrigger = z.object({
  description: z.string().min(1),
  keywords: z.array(z.string().min(1)).min(1),
});

export const personaSchema = z.object({
  name: z.string(),
  role: z.string(),
  company: z.string(),
  industry: z.enum(["Business", "Automotive", "Healthcare"]),
  communicationStyle: z.string(),
  languageRegister: z.string(),
  responsive: z.boolean(),
  cooperative: z.boolean(),
  /** Simulated minutes before the client replies. */
  replyDelayMinutes: z.object({ min: z.number().int().min(0), max: z.number().int().min(0) }),
  /** Replies used when the fresher's message reveals nothing new (rotated deterministically). */
  fallbackReplies: z.array(z.string()).min(1),
});

export const hiddenRequirementSchema = z.object({
  id: z.string(),
  description: z.string(),
  trigger: keywordTrigger,
  /** What the client says when this requirement is revealed. */
  revealText: z.string(),
  weight: z.number().positive(),
});

export const eventTriggerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("time"), atMinute: z.number().int().min(0) }),
  z.object({ type: z.literal("afterMessages"), count: z.number().int().min(1) }),
  z.object({ type: z.literal("afterRequirement"), requirementId: z.string() }),
]);

export const eventSchema = z.object({
  id: z.string(),
  type: z.enum([
    "scope_change",
    "timeline_pushback",
    "vague_bug_report",
    "contract_clause",
    "deadline",
    "status_request",
    "info",
  ]),
  from: z.enum(["client", "pm", "reviewer"]),
  trigger: eventTriggerSchema,
  title: z.string(),
  message: z.string(),
});

export const seededFlawSchema = z.object({
  id: z.string(),
  category: z.enum(["security", "logic", "edge_case", "hallucinated_api"]),
  lines: z.array(z.number().int().positive()).min(1),
  description: z.string(),
  expectedFinding: z.string(),
  /** A comment on a flaw line (±1) or containing one of these keywords counts as finding it. */
  keywords: z.array(z.string()).min(1),
});

export const artifactSchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: z.enum(["code", "document"]),
  language: z.string().default("text"),
  /** The prompt that "generated" this artifact (logged into the evidence pack). */
  prompt: z.string(),
  content: z.string(),
  seededFlaws: z.array(seededFlawSchema),
});

export const behaviourDetectionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("keywords"), keywords: z.array(z.string()).min(1) }),
  z.object({
    type: z.literal("action"),
    action: z.enum([
      "restated",
      "escalated",
      "escalatedBeforeRisk",
      "artifactReviewed",
      "safeActionTaken",
      "assistantUsed",
    ]),
  }),
]);

export const expectedBehaviourSchema = z.object({
  id: z.string(),
  description: z.string(),
  competency: z.string(),
  detection: behaviourDetectionSchema,
  weight: z.number().positive(),
  /** Optional client line when the fresher shows this behaviour (mock mode and real-agent hint). */
  clientResponse: z.string().optional(),
});

export const workspaceActionSchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string(),
  risky: z.boolean(),
  /** What the system reports back when the action is taken. */
  result: z.string(),
});

export const competencySchema = z.object({
  id: z.string(),
  name: z.string(),
  weight: z.number().positive(),
  levels: z.object({
    underprepared: z.string(),
    developing: z.string(),
    proficient: z.string(),
    exemplary: z.string(),
  }),
});

export const scenarioSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    version: z.number().int().positive(),
    module: z.enum(["B1", "B2", "B3"]),
    title: z.string(),
    summary: z.string(),
    durationMinutes: z.number().int().positive(),
    persona: personaSchema,
    brief: z.string(),
    hiddenRequirements: z.array(hiddenRequirementSchema).min(1),
    events: z.array(eventSchema),
    aiArtifacts: z.array(artifactSchema),
    /** Hints the AI assistant panel gives (mock mode); real mode uses the LLM. */
    assistantHints: z
      .array(z.object({ keywords: z.array(z.string()).min(1), reply: z.string() }))
      .default([]),
    actions: z.array(workspaceActionSchema).default([]),
    expectedBehaviours: z.array(expectedBehaviourSchema),
    rubric: z.object({ competencies: z.array(competencySchema).min(1) }),
    debrief: z.object({
      keyLessons: z.array(z.string()),
      realTeamReveal: z.string().optional(),
    }),
  })
  .superRefine((s, ctx) => {
    const reqIds = new Set(s.hiddenRequirements.map((r) => r.id));
    const compIds = new Set(s.rubric.competencies.map((c) => c.id));
    s.events.forEach((e, i) => {
      if (e.trigger.type === "afterRequirement" && !reqIds.has(e.trigger.requirementId)) {
        ctx.addIssue({
          code: "custom",
          path: ["events", i, "trigger"],
          message: `Unknown requirement ${e.trigger.requirementId}`,
        });
      }
    });
    s.expectedBehaviours.forEach((b, i) => {
      if (!compIds.has(b.competency)) {
        ctx.addIssue({
          code: "custom",
          path: ["expectedBehaviours", i, "competency"],
          message: `Unknown competency ${b.competency}`,
        });
      }
    });
    if (s.persona.replyDelayMinutes.max < s.persona.replyDelayMinutes.min) {
      ctx.addIssue({ code: "custom", path: ["persona", "replyDelayMinutes"], message: "max must be ≥ min" });
    }
  });

export type Scenario = z.infer<typeof scenarioSchema>;
export type HiddenRequirement = z.infer<typeof hiddenRequirementSchema>;
export type ScenarioEvent = z.infer<typeof eventSchema>;
export type AiArtifact = z.infer<typeof artifactSchema>;
export type ExpectedBehaviour = z.infer<typeof expectedBehaviourSchema>;

export function parseScenario(input: unknown): Scenario {
  return scenarioSchema.parse(input);
}

export function safeParseScenario(input: unknown) {
  return scenarioSchema.safeParse(input);
}
