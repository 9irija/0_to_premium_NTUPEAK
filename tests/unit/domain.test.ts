import { describe, expect, it } from "vitest";
import { businessRules } from "@/lib/domain/config";
import {
  finalise,
  gradeFor,
  hasConsecutiveLowGrades,
  passes,
  scoreToGrade,
  scoreToLevel,
  toMarks,
  weightedOverall,
  type CompetencyResult,
} from "@/lib/domain/grading";

describe("business rules config", () => {
  it("grade bands match the programme: A+ ≥ 93, A ≥ 86, B ≥ 72, C < 72, D < 50", () => {
    expect(businessRules.gradeBands.map((b) => [b.grade, b.min])).toEqual([
      ["A+", 93],
      ["A", 86],
      ["B", 72],
      ["C", 50],
      ["D", 0],
    ]);
  });
  it("Stage B pass rule: grade B or better (≥ 72%, the bottom of the B band) and no Underprepared", () => {
    expect(businessRules.stageBPass).toEqual({
      minOverall: 72,
      forbiddenLevel: "Underprepared",
      gradeCapIfForbidden: "C",
    });
    expect(businessRules.gradeBands.find((b) => b.grade === "B")!.min).toBe(
      businessRules.stageBPass.minOverall,
    );
  });
  it("rubrics are marked out of 240", () => {
    expect(businessRules.rubricTotalMarks).toBe(240);
  });
});

describe("scoreToGrade", () => {
  it.each([
    [100, "A+"],
    [93, "A+"],
    [92.9, "A"],
    [86, "A"],
    [85.9, "B"],
    [72, "B"],
    [71.9, "C"],
    [50, "C"],
    [49.9, "D"],
    [0, "D"],
  ])("%s → %s", (score, grade) => expect(scoreToGrade(score)).toBe(grade));
  it("clamps out-of-range and NaN", () => {
    expect(scoreToGrade(150)).toBe("A+");
    expect(scoreToGrade(-5)).toBe("D");
    expect(scoreToGrade(Number.NaN)).toBe("D");
  });
});

describe("scoreToLevel", () => {
  it.each([
    [86, "Exemplary"],
    [85, "Proficient"],
    [72, "Proficient"],
    [71, "Developing"],
    [50, "Developing"],
    [49, "Underprepared"],
  ])("%s → %s", (s, l) => expect(scoreToLevel(s)).toBe(l));
});

describe("weightedOverall and passes", () => {
  it("weights competencies", () => {
    expect(
      weightedOverall([
        { score: 100, weight: 3 },
        { score: 0, weight: 1 },
      ]),
    ).toBe(75);
    expect(weightedOverall([])).toBe(0);
  });
  it("a B passes: 72% is enough, 71.9% is not", () => {
    expect(passes(72, [{ level: "Proficient" }])).toBe(true);
    expect(passes(71.9, [{ level: "Developing" }])).toBe(false);
  });
  it("grade and pass always agree: B or better passes, C or worse fails", () => {
    const cases: [number, { level: "Proficient" | "Underprepared" | "Exemplary" }[]][] = [
      [100, [{ level: "Exemplary" }]],
      [93, [{ level: "Exemplary" }, { level: "Underprepared" }]],
      [80, [{ level: "Proficient" }]],
      [72, [{ level: "Proficient" }]],
      [71, [{ level: "Proficient" }]],
      [40, [{ level: "Underprepared" }]],
    ];
    for (const [overall, comps] of cases)
      expect(passes(overall, comps)).toBe(["A+", "A", "B"].includes(gradeFor(overall, comps)));
  });
  it("an Underprepared competency caps the grade at C", () => {
    expect(gradeFor(95, [{ level: "Exemplary" }, { level: "Underprepared" }])).toBe("C");
    expect(gradeFor(40, [{ level: "Underprepared" }])).toBe("D");
    expect(gradeFor(95, [{ level: "Exemplary" }])).toBe("A+");
  });
  it("converts percentages to marks out of 240", () => {
    expect(toMarks(100)).toBe(240);
    expect(toMarks(72)).toBe(172.8);
    expect(toMarks(50, 0.3)).toBe(36);
  });
  it("fails with any Underprepared competency even when the overall is high", () => {
    expect(passes(90, [{ level: "Exemplary" }, { level: "Underprepared" }])).toBe(false);
  });
  it("finalise recomputes levels, overall, grade and pass", () => {
    const comps: CompetencyResult[] = [
      {
        competency: "a",
        name: "A",
        weight: 1,
        score: 95,
        level: "Developing",
        evidence: ["x"],
        rationale: "",
      },
      {
        competency: "b",
        name: "B",
        weight: 1,
        score: 45,
        level: "Exemplary",
        evidence: ["y"],
        rationale: "",
      },
    ];
    const f = finalise(comps);
    expect(f.competencies.map((c) => c.level)).toEqual(["Exemplary", "Underprepared"]);
    expect(f.overall).toBe(70);
    expect(f.grade).toBe("C");
    expect(f.passed).toBe(false);
  });
});

describe("consecutive C alert", () => {
  it("triggers on two consecutive C-or-worse grades", () => {
    expect(hasConsecutiveLowGrades(["A", "C", "C"])).toBe(true);
    expect(hasConsecutiveLowGrades(["C", "D"])).toBe(true);
  });
  it("does not trigger otherwise", () => {
    expect(hasConsecutiveLowGrades(["C", "B", "C"])).toBe(false);
    expect(hasConsecutiveLowGrades(["C"])).toBe(false);
    expect(hasConsecutiveLowGrades([])).toBe(false);
  });
});
