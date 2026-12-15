import { describe, expect, it } from "vitest";
import {
  advancementCriteria,
  alertsFor,
  customerReadyCriteria,
  readiness,
  type FresherSnapshot,
  type SnapshotTask,
} from "@/lib/domain/gates";
import {
  baselineTfad,
  qualityMetrics,
  simulatorValidation,
  stageBScore,
  stageCOutcome,
  stageFunnel,
  tfadByBatch,
  timePerStage,
  type MetricsFresher,
} from "@/lib/domain/metrics";

const d = (s: string) => new Date(`${s}T09:00:00Z`);
const j = (
  module: string,
  overallScore: number,
  passed = overallScore > 75,
  grade = "A",
  at = "2026-09-10",
) => ({ module, passed, valid: true, grade, overallScore, createdAt: d(at) });
const t = (o: Partial<SnapshotTask>): SnapshotTask => ({
  id: Math.random().toString(),
  type: "LEAD",
  title: "x",
  deliveredDate: d("2026-12-01"),
  accepted: true,
  reviewRounds: 1,
  majorDefectsPost: 0,
  clientFeedbackScore: 5,
  moreWorkGiven: true,
  firstPassAccepted: true,
  hasEvidencePack: true,
  ...o,
});

const linhLike: FresherSnapshot = {
  stage: "C3",
  stageEnteredAt: d("2026-11-16"),
  judgements: [j("A", 88), j("B1", 100), j("B2", 98), j("B3", 99)],
  evidencePacks: [],
  explainChecks: [{ status: "PASSED" }],
  tasks: [t({ type: "SHADOW", reviewRounds: 0 }), t({ type: "CO_LEAD", reviewRounds: 2 }), t({})],
};

describe("customer-ready definition", () => {
  it("all six criteria met for Linh's journey", () => {
    const c = customerReadyCriteria(linhLike);
    expect(c).toHaveLength(6);
    expect(c.every((x) => x.met)).toBe(true);
    expect(readiness(linhLike)).toMatchObject({ next: "CUSTOMER_READY", allMet: true });
  });
  it("fails when a deliverable needed 3 review rounds", () => {
    const s = { ...linhLike, tasks: [...linhLike.tasks, t({ type: "CO_LEAD", reviewRounds: 3 })] };
    const c = customerReadyCriteria(s);
    expect(c.find((x) => x.id === "review-rounds")!.met).toBe(false);
    expect(c.find((x) => x.id === "end-to-end-case")!.met).toBe(false);
  });
  it("fails on an escaped major defect, missing explain-it pass, or no further work", () => {
    expect(
      customerReadyCriteria({ ...linhLike, tasks: [...linhLike.tasks, t({ majorDefectsPost: 1 })] }).find(
        (x) => x.id === "zero-escaped-major",
      )!.met,
    ).toBe(false);
    expect(
      customerReadyCriteria({ ...linhLike, explainChecks: [{ status: "FLAGGED" }] }).find(
        (x) => x.id === "explain-it",
      )!.met,
    ).toBe(false);
    expect(
      customerReadyCriteria({
        ...linhLike,
        tasks: [t({ type: "SHADOW" }), t({ type: "CO_LEAD" }), t({ moreWorkGiven: false })],
      }).find((x) => x.id === "client-feedback")!.met,
    ).toBe(false);
  });
  it("Stage B is passed only when B1, B2 and B3 each have a valid passing judgement", () => {
    const s = { ...linhLike, judgements: [j("B1", 90), j("B2", 90), j("B3", 70)] };
    expect(customerReadyCriteria(s)[0]!.met).toBe(false);
  });
});

describe("advancement gates", () => {
  it("A → B needs a passed viva (with security induction and domain track done)", () => {
    const training = {
      securityPassed: true,
      securityScore: 90,
      domain: "retail",
      domainName: "Retail & e-commerce",
      domainLessonsDone: 4,
      domainLessonsTotal: 4,
      domainQuizPassed: true,
    };
    const s: FresherSnapshot = { ...linhLike, stage: "A", judgements: [j("A", 70)], training };
    expect(readiness(s).allMet).toBe(false);
    expect(readiness({ ...s, judgements: [j("A", 70), j("A", 80)] }).allMet).toBe(true);
  });
  it("B → C1 needs Stage B, three simulator evidence packs and an explain-it pass", () => {
    const packs = ["s1", "s2", "s3"].map((id) => ({
      status: "SUBMITTED",
      sessionId: id,
      stageCTaskId: null,
    }));
    const s: FresherSnapshot = { ...linhLike, stage: "B", evidencePacks: packs };
    expect(advancementCriteria(s).every((c) => c.met)).toBe(true);
    expect(advancementCriteria({ ...s, evidencePacks: packs.slice(0, 2) }).every((c) => c.met)).toBe(false);
  });
  it("C2 → C3 needs an accepted co-lead deliverable with an evidence pack", () => {
    const s: FresherSnapshot = {
      ...linhLike,
      stage: "C2",
      tasks: [t({ type: "CO_LEAD", hasEvidencePack: false })],
    };
    expect(readiness(s).allMet).toBe(false);
    expect(readiness({ ...s, tasks: [t({ type: "CO_LEAD" })] }).allMet).toBe(true);
  });
});

describe("alerts", () => {
  it("flags two consecutive C grades and stalled progress, never more", () => {
    const s: FresherSnapshot = {
      ...linhLike,
      stage: "B",
      stageEnteredAt: d("2026-09-01"),
      judgements: [j("B1", 68, false, "C", "2026-09-10"), j("B2", 64, false, "C", "2026-09-20")],
    };
    const kinds = alertsFor(s, d("2026-12-15")).map((a) => a.kind);
    expect(kinds).toEqual(["consecutive-low-grades", "stalled"]);
    expect(alertsFor(linhLike, d("2026-12-15"))).toEqual([]);
  });
});

// ---------- dashboard metrics (fixture with hand-computed expectations) ----------
const task = (
  type: "SHADOW" | "CO_LEAD" | "LEAD",
  rr: number,
  fp: boolean,
  fb: number | null,
  maj = 0,
  min = 0,
) => ({
  type,
  deliveredDate: d("2026-11-01"),
  reviewRounds: rr,
  majorDefectsPost: maj,
  minorDefectsPost: min,
  firstPassAccepted: fp,
  clientFeedbackScore: fb,
});
const fresher = (
  id: string,
  batchId: string,
  sims: [number, number, number] | null,
  tasks: ReturnType<typeof task>[],
  tfad: number | null,
  stage: MetricsFresher["stage"] = "C3",
): MetricsFresher => ({
  id,
  name: id,
  batchId,
  stage,
  tfadDays: tfad,
  simScores: sims
    ? [
        { module: "B1", overall: sims[0] },
        { module: "B2", overall: sims[1] },
        { module: "B3", overall: sims[2] },
        { module: "B1", overall: 10 },
      ]
    : [],
  tasks,
  stageHistory: [{ stage: "A", enteredAt: d("2026-08-17"), exitedAt: d("2026-09-06") }],
});
const F = [
  fresher(
    "a",
    "b1",
    [80, 80, 80],
    [task("SHADOW", 0, true, 5), task("CO_LEAD", 1, true, 5), task("LEAD", 1, true, 5)],
    50,
    "CUSTOMER_READY",
  ),
  fresher("b", "b1", [90, 90, 90], [task("CO_LEAD", 2, false, 4, 0, 1)], 60),
  fresher("c", "b2", [70, 70, 70], [task("CO_LEAD", 3, false, 2, 1, 2)], null, "C2"),
  fresher("d", "b2", null, [], null, "A"),
];

describe("dashboard metrics", () => {
  it("quality metrics ignore shadow tasks", () => {
    expect(qualityMetrics(F.flatMap((f) => f.tasks))).toEqual({
      deliverables: 4,
      avgReviewRounds: 1.8,
      escapedMajor: 1,
      escapedMinor: 3,
      firstPassRate: 50,
      avgFeedback: 4,
    });
  });
  it("stage B score uses the best score per module and needs all three", () => {
    expect(stageBScore(F[0]!)).toBe(80);
    expect(stageBScore(F[3]!)).toBeNull();
  });
  it("composite outcome: 40% first pass, 30% feedback, 20% review rounds, 10% no escaped major", () => {
    expect(stageCOutcome(F[0]!.tasks)).toBe(100);
    expect(stageCOutcome(F[1]!.tasks)).toBe(45.8); // 0 + 0.3*0.75 + 0.2*(2/3) + 0.1 = 0.4583
    expect(stageCOutcome(F[2]!.tasks)).toBe(14.2); // 0 + 0.3*0.25 + 0.2*(1/3) + 0
    expect(stageCOutcome([])).toBeNull();
  });
  it("simulator validation reports 'not enough data' below the minimum sample", () => {
    const v = simulatorValidation(F);
    expect(v.n).toBe(3);
    expect(v.enough).toBe(false);
    expect(v.rho).toBeNull();
  });
  it("simulator validation computes Spearman when n ≥ 5", () => {
    const many = [0, 1, 2, 3, 4].map((i) =>
      fresher(
        `x${i}`,
        "b1",
        [70 + i * 5, 70 + i * 5, 70 + i * 5],
        [task("LEAD", 3 - Math.min(i, 2), i > 1, 2 + Math.min(i, 3))],
        60,
      ),
    );
    const v = simulatorValidation(many, "feedback");
    expect(v.enough).toBe(true);
    expect(v.rho).toBeCloseTo(0.975, 2);
  });
  it("TFAD per batch uses baselines for historical batches", () => {
    const batches = [
      { id: "h", name: "2025", startDate: d("2025-01-01"), isHistorical: true, baselineTfadDays: 90 },
      { id: "b1", name: "B1", startDate: d("2026-03-01"), isHistorical: false, baselineTfadDays: null },
      { id: "b2", name: "B2", startDate: d("2026-08-01"), isHistorical: false, baselineTfadDays: null },
    ];
    expect(tfadByBatch(F, batches).map((r) => [r.batch, r.avgTfad, r.n])).toEqual([
      ["2025", 90, 0],
      ["B1", 55, 2],
      ["B2", null, 0],
    ]);
    expect(baselineTfad(batches)).toBe(90);
  });
  it("funnel counts freshers at or beyond each stage", () => {
    expect(stageFunnel(F).map((s) => s.reached)).toEqual([4, 3, 3, 3, 2, 1]);
  });
  it("time per stage averages stays", () => {
    expect(timePerStage(F, d("2026-12-15"))[0]).toEqual({ stage: "A", avgDays: 20, n: 4 });
  });
});
