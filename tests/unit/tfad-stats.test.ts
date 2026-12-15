import { describe, expect, it } from "vitest";
import { computeTfad, meetsAcceptance, workingDaysBetween, type TfadTask } from "@/lib/domain/tfad";
import { describeCorrelation, mean, median, pearson, rank, spearman } from "@/lib/domain/stats";

const d = (s: string) => new Date(`${s}T09:00:00Z`);

describe("workingDaysBetween", () => {
  it("counts Mon–Fri only", () => {
    expect(workingDaysBetween(d("2026-12-07"), d("2026-12-14"))).toBe(5); // Mon → next Mon
    expect(workingDaysBetween(d("2026-12-11"), d("2026-12-14"))).toBe(1); // Fri → Mon
    expect(workingDaysBetween(d("2026-12-14"), d("2026-12-14"))).toBe(0);
    expect(workingDaysBetween(d("2026-12-14"), d("2026-12-10"))).toBe(0);
  });
  it("excludes configured holidays", () => {
    expect(workingDaysBetween(d("2026-09-01"), d("2026-09-03"))).toBe(1); // 2 Sep is a holiday
    expect(workingDaysBetween(d("2026-09-01"), d("2026-09-03"), [])).toBe(2);
  });
});

const task = (o: Partial<TfadTask>): TfadTask => ({
  id: "t",
  type: "CO_LEAD",
  deliveredDate: d("2026-11-10"),
  accepted: true,
  reviewRounds: 2,
  majorDefectsPost: 0,
  ...o,
});

describe("TFAD acceptance definition", () => {
  it("accepted, ≤ 2 review rounds, no escaped major defect, own deliverable", () => {
    expect(meetsAcceptance(task({}))).toBe(true);
    expect(meetsAcceptance(task({ reviewRounds: 3 }))).toBe(false);
    expect(meetsAcceptance(task({ majorDefectsPost: 1 }))).toBe(false);
    expect(meetsAcceptance(task({ accepted: false }))).toBe(false);
    expect(meetsAcceptance(task({ type: "SHADOW" }))).toBe(false);
    expect(meetsAcceptance(task({ deliveredDate: null }))).toBe(false);
  });
  it("Linh: start 17 Aug 2026, first accepted deliverable 10 Nov 2026 → 60 working days", () => {
    const r = computeTfad(d("2026-08-17"), [
      task({ id: "shadow", type: "SHADOW", deliveredDate: d("2026-10-14"), reviewRounds: 0 }),
      task({ id: "colead", deliveredDate: d("2026-11-10") }),
      task({ id: "lead", type: "LEAD", deliveredDate: d("2026-12-08"), reviewRounds: 1 }),
    ]);
    expect(r).toEqual({ days: 60, taskId: "colead" });
  });
  it("skips deliverables that fail acceptance and picks the earliest that passes", () => {
    const r = computeTfad(d("2026-08-17"), [
      task({ id: "bad", deliveredDate: d("2026-10-01"), reviewRounds: 4 }),
      task({ id: "good", deliveredDate: d("2026-10-20") }),
    ]);
    expect(r?.taskId).toBe("good");
  });
  it("is null without a start date or an accepted deliverable", () => {
    expect(computeTfad(null, [task({})])).toBeNull();
    expect(computeTfad(d("2026-08-17"), [task({ accepted: false })])).toBeNull();
  });
});

describe("statistics", () => {
  it("ranks with ties averaged", () => {
    expect(rank([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
  });
  it("spearman is 1 / -1 for monotonic data", () => {
    expect(spearman([1, 2, 3, 4], [10, 100, 1000, 10000])).toBeCloseTo(1);
    expect(spearman([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1);
  });
  it("matches a textbook example (ρ = 1 − 6Σd²/(n(n²−1)))", () => {
    const x = [86, 97, 99, 100, 101, 103, 106, 110, 112, 113];
    const y = [2, 20, 28, 27, 50, 29, 7, 17, 6, 12];
    expect(spearman(x, y)).toBeCloseTo(-0.1757575, 5);
  });
  it("returns null when undefined", () => {
    expect(spearman([1], [1])).toBeNull();
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
  });
  it("mean, median, description", () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(mean([])).toBeNull();
    expect(median([5, 1, 3, 2])).toBe(2.5);
    expect(describeCorrelation(0.7)).toBe("strong positive");
    expect(describeCorrelation(-0.3)).toBe("weak negative");
  });
});
