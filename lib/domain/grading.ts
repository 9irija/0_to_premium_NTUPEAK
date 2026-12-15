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
  minOverallExclusive: number;
  forbiddenLevel: RubricLevel;
}

/** Stage B pass rule: overall > 75 and no competency "Underprepared". */
export function passes(
  overall: number,
  competencies: { level: RubricLevel }[],
  rule: PassRule = businessRules.stageBPass,
): boolean {
  return overall > rule.minOverallExclusive && !competencies.some((c) => c.level === rule.forbiddenLevel);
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
    grade: scoreToGrade(overall),
    passed: passes(overall, withLevels, rule),
  };
}

/** True when the most recent N grades (chronological input) are all C or worse. */
export function hasConsecutiveLowGrades(gradesChronological: string[], rules = businessRules): boolean {
  const n = rules.consecutiveLowGradesForAlert;
  if (gradesChronological.length < n) return false;
  return gradesChronological.slice(-n).every((g) => (rules.atRiskGrades as readonly string[]).includes(g));
}
