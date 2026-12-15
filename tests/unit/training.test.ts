import { describe, expect, it } from "vitest";
import { lessonsToReview, publicQuestions, scoreQuiz } from "@/lib/training/quiz";
import { SECURITY_LESSONS, SECURITY_QUIZ } from "@/lib/training/security";
import { DOMAIN_KEYS, DOMAINS, getDomain, isDomainKey, lessonId, quizId } from "@/lib/training/domains";
import {
  advancementCriteria,
  domainTrackComplete,
  securityPassed,
  type FresherSnapshot,
} from "@/lib/domain/gates";
import { loadScenarioFiles } from "@/lib/scenarios/load";
import { businessRules } from "@/lib/domain/config";

const allRight = (qs: typeof SECURITY_QUIZ) => Object.fromEntries(qs.map((q) => [q.id, q.answer]));

describe("quiz scoring", () => {
  it("scores 100% when every answer is right", () => {
    const r = scoreQuiz(SECURITY_QUIZ, allRight(SECURITY_QUIZ), 80);
    expect(r).toMatchObject({ score: 100, correct: 10, total: 10, passed: true });
  });

  it("applies the pass mark at the boundary and counts unanswered as wrong", () => {
    const answers: Record<string, number | null> = allRight(SECURITY_QUIZ);
    answers.s1 = (SECURITY_QUIZ[0]!.answer + 1) % 4;
    answers.s2 = null;
    const r = scoreQuiz(SECURITY_QUIZ, answers, 80);
    expect(r.score).toBe(80);
    expect(r.passed).toBe(true);
    answers.s3 = 99; // out of range → unanswered
    const r2 = scoreQuiz(SECURITY_QUIZ, answers, 80);
    expect(r2.score).toBe(70);
    expect(r2.passed).toBe(false);
    expect(lessonsToReview(r2).sort()).toEqual(["classification", "code-ai", "data"]);
  });

  it("never sends answers or explanations to the browser", () => {
    const pub = publicQuestions(SECURITY_QUIZ);
    for (const q of pub) {
      expect(q).not.toHaveProperty("answer");
      expect(q).not.toHaveProperty("explanation");
    }
  });
});

describe("training content", () => {
  it("security quiz questions point at real lessons and have valid answers", () => {
    const keys = new Set(SECURITY_LESSONS.map((l) => l.key));
    expect(SECURITY_LESSONS.length).toBeGreaterThanOrEqual(6);
    for (const q of SECURITY_QUIZ) {
      expect(keys.has(q.lessonKey)).toBe(true);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
    }
    // Every lesson is examined at least once.
    expect(new Set(SECURITY_QUIZ.map((q) => q.lessonKey))).toEqual(keys);
  });

  it("covers automotive, healthcare, finance and retail, each with lessons, glossary and a quiz", () => {
    expect([...DOMAIN_KEYS]).toEqual(["automotive", "healthcare", "finance", "retail"]);
    for (const d of DOMAINS) {
      const lessonKeys = new Set(d.lessons.map((l) => l.key));
      expect(d.lessons.length).toBeGreaterThanOrEqual(3);
      expect(d.glossary.length).toBeGreaterThanOrEqual(5);
      expect(d.quiz.length).toBeGreaterThanOrEqual(3);
      for (const q of d.quiz) {
        expect(lessonKeys.has(q.lessonKey)).toBe(true);
        expect(q.answer).toBeLessThan(q.options.length);
      }
      // Passing is possible with one mistake at most where the pass mark allows it.
      expect(scoreQuiz(d.quiz, allRight(d.quiz), businessRules.training.domainQuizPassMark).passed).toBe(
        true,
      );
    }
  });

  it("links every domain to scenarios that exist", () => {
    const slugs = new Set(loadScenarioFiles().map((s) => s.slug));
    for (const d of DOMAINS) {
      expect(d.scenarioSlugs.length).toBeGreaterThan(0);
      for (const s of d.scenarioSlugs) expect(slugs.has(s)).toBe(true);
    }
  });

  it("namespaces progress keys and validates domain keys", () => {
    expect(lessonId("security", "phishing")).toBe("security:phishing");
    expect(quizId("finance")).toBe("finance:quiz");
    expect(isDomainKey("healthcare")).toBe(true);
    expect(isDomainKey("crypto")).toBe(false);
    expect(getDomain("retail")?.name).toBe("Retail & e-commerce");
  });
});

describe("Stage A gate with training", () => {
  const base: FresherSnapshot = {
    stage: "A",
    stageEnteredAt: new Date("2026-12-01"),
    judgements: [
      {
        module: "A",
        passed: true,
        valid: true,
        grade: "A",
        overallScore: 88,
        createdAt: new Date("2026-12-10"),
      },
    ],
    evidencePacks: [],
    explainChecks: [],
    tasks: [],
  };
  const done = {
    securityPassed: true,
    securityScore: 90,
    domain: "healthcare",
    domainName: "Healthcare",
    domainLessonsDone: 4,
    domainLessonsTotal: 4,
    domainQuizPassed: true,
  };

  it("blocks advancement without the security induction, even with a passed viva", () => {
    const c = advancementCriteria(base);
    expect(c.find((x) => x.id === "viva")!.met).toBe(true);
    expect(c.find((x) => x.id === "security")!.met).toBe(false);
    expect(c.every((x) => x.met)).toBe(false);
  });

  it("requires every domain lesson and the knowledge check", () => {
    expect(domainTrackComplete({ training: { ...done, domainLessonsDone: 3 } })).toBe(false);
    expect(domainTrackComplete({ training: { ...done, domainQuizPassed: false } })).toBe(false);
    expect(domainTrackComplete({ training: { ...done, domain: null } })).toBe(false);
    expect(domainTrackComplete({ training: done })).toBe(true);
    expect(securityPassed({ training: done })).toBe(true);
  });

  it("is met when security, domain track and viva are all done", () => {
    const c = advancementCriteria({ ...base, training: done });
    expect(c.map((x) => x.id)).toEqual(["security", "domain-track", "viva"]);
    expect(c.every((x) => x.met)).toBe(true);
  });
});
