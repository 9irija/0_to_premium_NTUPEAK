import { businessRules, type RubricLevel } from "./config";

export interface CompetencyResult {
  competency: string;
  name: string;
  weight: number;
  score: number;
  level: RubricLevel;
  evidence: string[];
  rationale: string;
}

export function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score * 10) / 10));
}

export function scoreToGrade(score: number, rules = businessRules): string {
  const s = clampScore(score);
  for (const band of rules.gradeBands) if (s >= band.min) return band.grade;
  return rules.gradeBands[rules.gradeBands.length - 1]!.grade;
}

export function scoreToLevel(score: number, rules = businessRules): RubricLevel {
  const s = clampScore(score);
  for (const band of rules.levelBands) if (s >= band.min) return band.level;
  return "Underprepared";
}

/** Weighted mean of competency scores. Weights need not sum to 1. */
export function weightedOverall(items: { score: number; weight: number }[]): number {
  const totalWeight = items.reduce((sum, i) => sum + Math.max(0, i.weight), 0);
  if (totalWeight === 0) return 0;
  const sum = items.reduce((acc, i) => acc + clampScore(i.score) * Math.max(0, i.weight), 0);
  return clampScore(sum / totalWeight);
}

export interface PassRule {
  /** Minimum overall percentage (inclusive): the bottom of the B band. */
  minOverall: number;
  forbiddenLevel: RubricLevel;
  /** Grade given when a competency is at the forbidden level and the score alone would be higher. */
  gradeCapIfForbidden: string;
}

const gradeRank = (grade: string, rules = businessRules) =>
  rules.gradeBands.findIndex((b) => b.grade === grade);

/** Grade from the overall score, capped when any competency is at the forbidden level. */
export function gradeFor(
  overall: number,
  competencies: { level: RubricLevel }[],
  rule: PassRule = businessRules.stageBPass,
  rules = businessRules,
): string {
  const grade = scoreToGrade(overall, rules);
  const forbidden = competencies.some((c) => c.level === rule.forbiddenLevel);
  return forbidden && gradeRank(grade, rules) < gradeRank(rule.gradeCapIfForbidden, rules)
    ? rule.gradeCapIfForbidden
    : grade;
}

/** Pass rule: grade B or better, i.e. overall ≥ 72% and no competency "Underprepared". */
export function passes(
  overall: number,
  competencies: { level: RubricLevel }[],
  rule: PassRule = businessRules.stageBPass,
): boolean {
  return overall >= rule.minOverall && !competencies.some((c) => c.level === rule.forbiddenLevel);
}

/** Marks out of the rubric total (240) for a percentage score and its share of the weights. */
export function toMarks(score: number, weightShare = 1, total = businessRules.rubricTotalMarks): number {
  return Math.round((clampScore(score) / 100) * weightShare * total * 10) / 10;
}

/** Recompute level/overall/grade/pass after scores change (e.g. a mentor override). */
export function finalise(competencies: CompetencyResult[], rule: PassRule = businessRules.stageBPass) {
  const withLevels = competencies.map((c) => ({
    ...c,
    score: clampScore(c.score),
    level: scoreToLevel(c.score),
  }));
  const overall = weightedOverall(withLevels);
  return {
    competencies: withLevels,
    overall,
    grade: gradeFor(overall, withLevels, rule),
    passed: passes(overall, withLevels, rule),
  };
}

/** True when the most recent N grades (chronological input) are all C or worse. */
export function hasConsecutiveLowGrades(gradesChronological: string[], rules = businessRules): boolean {
  const n = rules.consecutiveLowGradesForAlert;
  if (gradesChronological.length < n) return false;
  return gradesChronological.slice(-n).every((g) => (rules.atRiskGrades as readonly string[]).includes(g));
}
