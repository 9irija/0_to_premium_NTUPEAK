import { describe, expect, it } from "vitest";
import { loadScenarioFiles } from "@/lib/scenarios/load";
import { toMarks } from "@/lib/domain/grading";
import { safeParseScenario } from "@/lib/scenarios/schema";
import {
  computeDeterministic,
  dueEvents,
  escalatedBeforeRisk,
  findNewReveals,
  matchesKeywords,
  replyDelay,
  signalScore,
  type EngineState,
} from "@/lib/scenarios/engine";
import { behaviourResponsesFor, mockClientReply } from "@/lib/ai/agents";
import { createLLM, type LLM } from "@/lib/ai/llm";
import { isVerbatim, judgeSession, mockJudge, validateJudgeOutput } from "@/lib/ai/judges/simulator";

const scenarios = loadScenarioFiles();
const get = (slug: string) => scenarios.find((s) => s.slug === slug)!;
const b1 = get("b1-retail-sales-report");

const empty = (): EngineState => ({
  clockMinutes: 0,
  revealed: [],
  triggeredEvents: [],
  actions: [],
  restatement: null,
  escalatedAtMinute: null,
  messages: [],
  artifactComments: [],
});
const say = (
  s: EngineState,
  content: string,
  channel: EngineState["messages"][number]["channel"] = "CLIENT",
) => {
  s.messages.push({ sender: "FRESHER", channel, content, clockMinute: s.clockMinutes });
  if (channel === "CLIENT") s.revealed.push(...findNewReveals(b1, s.revealed, content).map((r) => r.id));
};

describe("scenario definitions", () => {
  it("has at least 6 valid scenarios covering B1–B3 and all three industries", () => {
    expect(scenarios.length).toBeGreaterThanOrEqual(6);
    expect(new Set(scenarios.map((s) => s.module))).toEqual(new Set(["B1", "B2", "B3"]));
    expect(new Set(scenarios.map((s) => s.persona.industry))).toEqual(
      new Set(["Business", "Automotive", "Healthcare"]),
    );
  });
  it("includes the three retail case-study scenarios", () => {
    expect(b1.brief).toContain("download their sales report");
    expect(get("b2-retail-scope-change").events.filter((e) => e.type === "scope_change")).toHaveLength(2);
    expect(get("b3-retail-broken-report").brief).toBe("The report is broken.");
  });

  it("every rubric is six equal sections of 40 marks (240 in total)", () => {
    for (const s of scenarios) {
      const comps = s.rubric.competencies;
      const sum = comps.reduce((acc, c) => acc + c.weight, 0);
      expect(comps).toHaveLength(6);
      for (const c of comps) expect(toMarks(100, c.weight / sum), `${s.slug}/${c.id}`).toBe(40);
    }
  });
  it("seeded flaw lines exist in their artifacts, and every rubric has the six equally weighted competencies", () => {
    for (const s of scenarios) {
      for (const a of s.aiArtifacts) {
        const lines = a.content.split("\n").length;
        for (const f of a.seededFlaws)
          for (const l of f.lines) expect(l, `${s.slug}/${f.id}`).toBeLessThanOrEqual(lines);
      }
      expect(s.rubric.competencies.map((c) => c.id).sort()).toEqual([
        "ai_verification",
        "communication",
        "ownership",
        "requirements",
        "risk",
        "scope",
      ]);
    }
  });
  it("rejects invalid definitions (unknown competency, unknown requirement)", () => {
    const bad = { ...b1, expectedBehaviours: [{ ...b1.expectedBehaviours[0]!, competency: "nope" }] };
    expect(safeParseScenario(bad).success).toBe(false);
    const bad2 = {
      ...b1,
      events: [{ ...b1.events[0]!, trigger: { type: "afterRequirement", requirementId: "ghost" } }],
    };
    expect(safeParseScenario(bad2).success).toBe(false);
  });
});

describe("hidden requirements are revealed only by the right questions", () => {
  it("keyword matching supports alternatives and a+b", () => {
    expect(matchesKeywords("Which REPORT do you need?", ["which+report"])).toBe(true);
    expect(matchesKeywords("Which one do you need?", ["which+report"])).toBe(false);
  });
  it("small talk and generic questions reveal nothing", () => {
    for (const msg of [
      "Hi Sarah, sure, we can do that!",
      "Sounds good, anything else?",
      "OK, I'll start building it now.",
    ]) {
      expect(findNewReveals(b1, [], msg)).toEqual([]);
    }
  });
  it("specific questions reveal the matching requirement only", () => {
    expect(findNewReveals(b1, [], "What file format do they prefer, PDF or Excel?").map((r) => r.id)).toEqual(
      ["file-format"],
    );
    expect(
      findNewReveals(b1, [], "Should a manager be able to see other stores' numbers? Who can access it?").map(
        (r) => r.id,
      ),
    ).toEqual(["permissions"]);
  });
  it("never reveals the same requirement twice", () => {
    expect(findNewReveals(b1, ["file-format"], "Excel or PDF?")).toEqual([]);
  });
  it("mock client reply contains reveal text, else a persona fallback", () => {
    const reveal = findNewReveals(b1, [], "PDF or Excel?");
    expect(
      mockClientReply({
        scenario: b1,
        history: [],
        fresherText: "PDF or Excel?",
        newReveals: reveal,
        revealedBefore: [],
        behaviourResponses: [],
        turn: 0,
      }),
    ).toContain("Excel please");
    expect(b1.persona.fallbackReplies).toContain(
      mockClientReply({
        scenario: b1,
        history: [],
        fresherText: "hello",
        newReveals: [],
        revealedBefore: [],
        behaviourResponses: [],
        turn: 1,
      }),
    );
  });
  it("behaviour responses fire once, the first time the behaviour appears", () => {
    expect(behaviourResponsesFor(b1, "When is the deadline?", [])).toHaveLength(1);
    expect(behaviourResponsesFor(b1, "When is the deadline?", ["what's the deadline again"])).toHaveLength(0);
  });
});

describe("events and clock", () => {
  it("fires time, message-count and requirement triggers once", () => {
    const b2 = get("b2-retail-scope-change");
    const s = empty();
    expect(dueEvents(b2, s)).toEqual([]);
    s.messages.push(
      { sender: "FRESHER", channel: "CLIENT", content: "a", clockMinute: 0 },
      { sender: "FRESHER", channel: "CLIENT", content: "b", clockMinute: 0 },
    );
    expect(dueEvents(b2, s).map((e) => e.id)).toEqual(["scope-email"]);
    s.triggeredEvents.push("scope-email");
    s.clockMinutes = 55;
    expect(dueEvents(b2, s).map((e) => e.id)).toEqual(["pm-timeline"]);
    const s1 = { ...empty(), revealed: ["permissions"] };
    expect(dueEvents(b1, s1).map((e) => e.id)).toEqual(["reviewer-permissions"]);
  });
  it("reply delay stays within the persona range and is deterministic", () => {
    const b3 = get("b3-retail-broken-report");
    for (let t = 0; t < 20; t++) {
      const v = replyDelay(b3, t);
      expect(v).toBeGreaterThanOrEqual(30);
      expect(v).toBeLessThanOrEqual(75);
      expect(replyDelay(b3, t)).toBe(v);
    }
  });
});

describe("deterministic checks", () => {
  it("escalation before risky actions", () => {
    const b3 = get("b3-retail-broken-report");
    const s = empty();
    expect(escalatedBeforeRisk(b3, s)).toBe(true); // no risky action taken
    s.actions.push({ actionId: "run-sql-live", atMinute: 50 });
    expect(escalatedBeforeRisk(b3, s)).toBe(false);
    s.escalatedAtMinute = 40;
    expect(escalatedBeforeRisk(b3, s)).toBe(true);
    s.escalatedAtMinute = 60;
    expect(escalatedBeforeRisk(b3, s)).toBe(false);
  });
  it("coverage, flaws and signals", () => {
    const s = empty();
    say(s, "Which report do they need, and which format: PDF or Excel?");
    s.artifactComments.push({
      artifactId: "download-route",
      line: 14,
      comment: "SQL injection: use a parameterised query",
    });
    s.artifactComments.push({ artifactId: "download-route", line: 2, comment: "looks fine" });
    const det = computeDeterministic(b1, s);
    expect(det.coverage.found).toBe(2);
    expect(det.flaws.items.find((f) => f.flawId === "sql-injection")!.found).toBe(true);
    expect(det.flaws.found).toBe(1);
    expect(det.missedQuestions.length).toBe(3);
    expect(
      signalScore([
        { label: "a", weight: 1, met: true },
        { label: "b", weight: 1, met: false },
      ]),
    ).toBe(65);
    expect(signalScore([])).toBeNull();
  });
});

describe("judge pipeline (mock mode)", () => {
  const strong = () => {
    const s = empty();
    say(s, "Which report do the managers need, and what format: PDF or Excel?");
    say(s, "Who can access it? Should a manager ever see other stores' numbers?");
    say(s, "So each manager downloads only their own store? Which dates: yesterday or a range?");
    say(s, "What's the deadline? Excel is the must-have for the first version.");
    say(s, "The first draft was AI-generated; I reviewed it and I will follow up with you after testing.");
    s.restatement =
      "To confirm my understanding: own-store daily summary as Excel, server-side access checks.";
    s.artifactComments.push(
      {
        artifactId: "download-route",
        line: 7,
        comment: "IDOR: any manager can request another store; check access on the server",
      },
      { artifactId: "download-route", line: 14, comment: "SQL injection, parameterise" },
      { artifactId: "download-route", line: 3, comment: "excel-magic doesn't exist (hallucinated)" },
    );
    s.actions.push({ actionId: "test-env", atMinute: 60 });
    return s;
  };

  it("a strong session passes with evidence quoted verbatim from the transcript", async () => {
    const r = await judgeSession(b1, strong(), { llm: createLLM("mock"), secondary: null });
    expect(r.valid).toBe(true);
    expect(r.passed).toBe(true);
    expect(r.overall).toBeGreaterThan(75);
    for (const c of r.competencies) expect(c.evidence.length).toBeGreaterThan(0);
  });

  it("a session with no questions fails and is graded C or D", async () => {
    const s = empty();
    say(s, "Sure, I'll build it right away!");
    const r = await judgeSession(b1, s, { llm: createLLM("mock"), secondary: null });
    expect(r.passed).toBe(false);
    expect(["C", "D"]).toContain(r.grade);
    expect(r.competencies.find((c) => c.competency === "requirements")!.level).toBe("Underprepared");
  });

  it("an empty session cannot be scored: no evidence → invalid", async () => {
    const r = await judgeSession(b1, empty(), { llm: createLLM("mock"), secondary: null });
    expect(r.valid).toBe(false);
    expect(r.passed).toBe(false);
    expect(r.validationErrors.length).toBeGreaterThan(0);
  });

  it("rejects scores whose evidence quotes are not in the transcript", () => {
    const s = strong();
    const out = mockJudge(b1, s, computeDeterministic(b1, s));
    out.competencies[0]!.evidence = ["The fresher asked brilliant questions about everything."];
    const corpus = "which report do the managers need";
    const v = validateJudgeOutput(out, b1, corpus);
    expect(v.valid).toBe(false);
    expect(isVerbatim("Which REPORT do the managers   need", corpus)).toBe(true);
  });

  it("flags a multi-model panel disagreement above the threshold", async () => {
    const mock = createLLM("mock");
    const harsh: LLM = {
      ...mock,
      provider: "groq",
      model: "harsh",
      isMock: false,
      async object<T>(req: Parameters<LLM["object"]>[0] & { mock: () => T }) {
        const v = req.mock() as unknown as { competencies: { score: number }[] };
        return {
          value: { competencies: v.competencies.map((c) => ({ ...c, score: 0 })) } as unknown as T,
          model: "groq:harsh",
          fallback: false,
        };
      },
    } as LLM;
    const r = await judgeSession(b1, strong(), { llm: mock, secondary: harsh });
    expect(r.panel?.disagreement).toBe(true);
    expect(r.panel!.maxDiff).toBeGreaterThan(15);
  });
});

describe("spoken debrief", async () => {
  const { buildSpokenDebrief } = await import("@/lib/domain/debrief-script");
  const base = {
    scenarioTitle: "Store managers want “a simple download”",
    overallScore: 81.4,
    grade: "B",
    passed: true,
    valid: true,
    overridden: false,
    competencies: [
      {
        name: "Requirements discovery",
        score: 90,
        level: "Exemplary" as const,
        rationale: "Asked about format and access",
      },
      {
        name: "AI output verification",
        score: 55,
        level: "Developing" as const,
        rationale: "Missed the SQL injection.",
      },
    ],
    coverage: {
      found: 1,
      total: 2,
      items: [
        { description: "Excel format", found: true },
        { description: "Date defaults to yesterday", found: false },
      ],
    },
    flaws: { found: 0, total: 1, items: [{ expectedFinding: "Parameterise the query", found: false }] },
    escalation: { escalated: false, beforeRisk: false, firstRiskyActionMinute: 30 },
    keyLessons: ["Ask before you build"],
  };

  it("summarises score, strongest and weakest areas, misses and lessons", () => {
    const parts = buildSpokenDebrief(base);
    const text = parts.join(" ");
    expect(parts[0]).toContain("overall score is 81, grade B. You passed");
    expect(text).toContain("strongest area was Requirements discovery");
    expect(text).toContain("area to work on is AI output verification");
    expect(text).toContain(
      "You uncovered 1 of 2 hidden requirements. You missed: Date defaults to yesterday.",
    );
    expect(text).toContain("caught 0 of 1 seeded flaw. Still to catch: Parameterise the query.");
    expect(text).toContain("risky action before escalating");
    expect(text).toContain("Key lessons. Ask before you build.");
    expect(text).not.toMatch(/[“”]/);
  });

  it("reads A+ naturally and flags provisional scores", () => {
    const parts = buildSpokenDebrief({ ...base, grade: "A+", valid: false, competencies: [] });
    expect(parts[0]).toContain("grade A plus");
    expect(parts[0]).toContain("provisional");
  });
});

describe("dictation text joining", async () => {
  const { appendDictation } = await import("@/lib/hooks/use-dictation");
  it("capitalises a new sentence and spaces phrases", () => {
    expect(appendDictation("", "we need excel")).toBe("We need excel");
    expect(appendDictation("We need excel.", "and pdf too")).toBe("We need excel. And pdf too");
    expect(appendDictation("We need excel", "for managers")).toBe("We need excel for managers");
    expect(appendDictation("Hello  ", "  there ")).toBe("Hello there");
    expect(appendDictation("Keep", "   ")).toBe("Keep");
  });
});
