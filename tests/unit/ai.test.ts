import { afterEach, describe, expect, it } from "vitest";
import { resolveProvider, parseProvider } from "@/lib/ai/providers";
import { checkRateLimit, LruCache, RateLimitError, resetRateLimits } from "@/lib/ai/guards";
import { createLLM } from "@/lib/ai/llm";
import { loadPrompt, renderPrompt } from "@/lib/ai/prompts";
import { cosine, embed, tokenize } from "@/lib/ai/embeddings";
import {
  deterministicVerdict,
  evaluateExplainAnswer,
  pastedOverlap,
  type ExplainQuestion,
} from "@/lib/ai/judges/explain";
import { deterministicPackFlags } from "@/lib/ai/judges/evidence";
import {
  mockEvaluateAnswer,
  needsFollowUp,
  scoreViva,
  type VivaChunk,
  type VivaTurn,
} from "@/lib/ai/judges/viva";
import { mockAlumniAnswer } from "@/lib/ai/judges/alumni";
import { z } from "zod";

afterEach(() => resetRateLimits());

describe("provider abstraction", () => {
  it("falls back to mock when the provider's key is missing", () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    expect(resolveProvider("gemini")).toBe("mock");
    expect(resolveProvider("nonsense")).toBe("mock");
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
    expect(resolveProvider("gemini")).toBe("gemini");
    expect(parseProvider("google")).toBe("gemini");
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  });
  it("mock LLM is deterministic and validates objects with Zod", async () => {
    const llm = createLLM("mock");
    expect((await llm.text({ task: "t", system: "s", messages: [], mock: () => "hi" })).value).toBe("hi");
    await expect(
      llm.object({
        task: "t",
        system: "s",
        prompt: "p",
        schema: z.object({ n: z.number() }),
        mock: () => ({ n: "x" }) as never,
      }),
    ).rejects.toThrow();
  });
});

describe("rate limiting and caching", () => {
  it("blocks after the limit within the window", () => {
    for (let i = 0; i < 3; i++) checkRateLimit("u1", 3, 60_000, 1000 + i);
    expect(() => checkRateLimit("u1", 3, 60_000, 2000)).toThrow(RateLimitError);
    expect(() => checkRateLimit("u1", 3, 60_000, 62_000)).not.toThrow();
  });
  it("LRU evicts the least recently used entry", () => {
    const c = new LruCache<number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.get("a");
    c.set("c", 3);
    expect(c.get("b")).toBeUndefined();
    expect(c.get("a")).toBe(1);
  });
});

describe("versioned prompts", () => {
  it("loads the latest version and refuses missing variables", () => {
    expect(loadPrompt("judge-simulator").id).toBe("judge-simulator.v1");
    expect(() => renderPrompt("alumni-answer", { tips: "x" })).toThrow(/question/);
    expect(renderPrompt("alumni-answer", { tips: "[1] tip", question: "q?" }).text).toContain("[1] tip");
  });
});

describe("embeddings", () => {
  it("are normalised, and similar texts are closer than unrelated ones", () => {
    const a = embed("escalate to the senior before touching production");
    const b = embed("always escalate to a senior engineer before production changes");
    const c = embed("tips for the viva on company data policy");
    expect(cosine(a, a)).toBeCloseTo(1, 3);
    expect(cosine(a, b)).toBeGreaterThan(cosine(a, c));
    expect(tokenize("Đà Lạt stores")).toEqual(["da", "lat", "store"]);
  });
});

describe("explain-it check", () => {
  const q: ExplainQuestion = {
    id: "q1",
    focus: "line 14",
    question: "Why did you parameterise this query?",
    reference: "SELECT * FROM sales WHERE store_id = '${storeId}'",
    aiText:
      "const rows = await db.query(`SELECT * FROM sales WHERE store_id = '${storeId}' AND day = '${date}'`); the query fetches the sales report for the requested store and date",
  };
  it("flags pasted answers", () => {
    const pasted = "the query fetches the sales report for the requested store and date";
    expect(pastedOverlap(pasted, q.aiText)).toBeGreaterThan(0.9);
    expect(deterministicVerdict(q, pasted)?.verdict).toBe("pasted");
  });
  it("flags answers too short to show understanding", () => {
    expect(deterministicVerdict(q, "to be safe")?.verdict).toBe("shallow");
  });
  it("accepts a reasoned answer in the fresher's own words", async () => {
    const r = await evaluateExplainAnswer(
      q,
      "Because the storeId comes from the URL, someone could inject SQL into the query string, so I pass it as a parameter which means the database treats it as data.",
      undefined,
      createLLM("mock"),
    );
    expect(r.verdict).toBe("understood");
  });
});

describe("evidence pack flags", () => {
  it("flags empty, thin and unverified sections", () => {
    const flags = deterministicPackFlags({
      understanding: "",
      clarifications: "We talked.",
      aiGenerated: "x",
      verification:
        "It looked fine to me and the manager seemed happy with the general result overall honestly.",
      changes: "",
      risks: "",
    });
    const by = (s: string) => flags.filter((f) => f.section === s).map((f) => f.issue);
    expect(by("understanding")[0]).toMatch(/Missing/);
    expect(by("clarifications")[0]).toMatch(/Too thin/);
    expect(by("verification").some((i) => /No concrete verification/.test(i))).toBe(true);
  });
});

describe("viva", () => {
  const chunk: VivaChunk = {
    id: "c",
    topic: "AI literacy",
    title: "Verify",
    content: "",
    meta: {
      questions: ["Q?"],
      keyTerms: ["hallucination", "documentation", "test environment", "verify"],
      followUp: "f",
    },
  };
  it("scores answers by key ideas and caps very short answers", () => {
    expect(
      mockEvaluateAnswer(
        chunk,
        "I would verify it against the documentation and run it in a test environment.",
      ).score,
    ).toBeGreaterThanOrEqual(86);
    expect(mockEvaluateAnswer(chunk, "verify documentation").score).toBeLessThanOrEqual(40);
  });
  it("asks one adaptive follow-up on a weak answer", () => {
    const weak: VivaTurn = {
      id: "t1",
      topic: "AI literacy",
      question: "q",
      chunkIds: [],
      isFollowUp: false,
      score: 40,
    };
    expect(needsFollowUp([weak], weak)).toBe(true);
    const follow: VivaTurn = { ...weak, id: "t2", isFollowUp: true, score: 45 };
    expect(needsFollowUp([weak, follow], follow)).toBe(false);
  });
  it("final score: follow-up weighs 60%, unanswered topics count as zero", () => {
    const turns: VivaTurn[] = [
      { id: "1", topic: "Company policy", question: "", chunkIds: [], isFollowUp: false, score: 90 },
      { id: "2", topic: "Core concepts", question: "", chunkIds: [], isFollowUp: false, score: 90 },
      { id: "3", topic: "AI literacy", question: "", chunkIds: [], isFollowUp: false, score: 40 },
      { id: "4", topic: "AI literacy", question: "", chunkIds: [], isFollowUp: true, score: 90 },
      { id: "5", topic: "Soft skills", question: "", chunkIds: [], isFollowUp: false, score: 90 },
      { id: "6", topic: "Security awareness", question: "", chunkIds: [], isFollowUp: false, score: 90 },
      { id: "7", topic: "Professional ownership", question: "", chunkIds: [], isFollowUp: false, score: 90 },
    ];
    const r = scoreViva(turns);
    expect(r.competencies.find((c) => c.name === "AI literacy")!.score).toBe(70);
    expect(r.overall).toBe(86.7);
    expect(r.passed).toBe(true);
    expect(scoreViva(turns.slice(0, 2)).passed).toBe(false);
  });
});

describe("alumni chat (mock)", () => {
  it("cites tips by number, or says honestly there are none", () => {
    expect(
      mockAlumniAnswer("q", [
        {
          id: "1",
          module: "B2",
          tip: "List the changes.",
          usefulness: 5,
          batchName: "2026 Batch 1",
          distance: 0.2,
        },
      ]),
    ).toContain("[1]");
    expect(mockAlumniAnswer("q", [])).toMatch(/haven't left tips/);
  });
});
