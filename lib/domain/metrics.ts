import { businessRules, SIM_MODULES, STAGES, type StageId } from "./config";
import { mean, median, spearman } from "./stats";

export interface MetricsTask {
  type: "SHADOW" | "CO_LEAD" | "LEAD";
  deliveredDate: Date | null;
  reviewRounds: number;
  majorDefectsPost: number;
  minorDefectsPost: number;
  firstPassAccepted: boolean;
  clientFeedbackScore: number | null;
}

export interface MetricsFresher {
  id: string;
  name: string;
  batchId: string | null;
  stage: StageId;
  tfadDays: number | null;
  /** Best judged score per simulator module. */
  simScores: { module: string; overall: number }[];
  tasks: MetricsTask[];
  stageHistory: { stage: StageId; enteredAt: Date; exitedAt: Date | null }[];
}

export interface MetricsBatch {
  id: string;
  name: string;
  startDate: Date;
  isHistorical: boolean;
  baselineTfadDays: number | null;
}

const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

/** Only the fresher's own deliverables (not shadowing) count for customer-side quality. */
export const deliverables = (tasks: MetricsTask[]) =>
  tasks.filter((t) => t.type !== "SHADOW" && t.deliveredDate !== null);

export function qualityMetrics(tasks: MetricsTask[]) {
  const d = deliverables(tasks);
  const feedback = d.map((t) => t.clientFeedbackScore).filter((v): v is number => v !== null);
  return {
    deliverables: d.length,
    avgReviewRounds: round1(mean(d.map((t) => t.reviewRounds))),
    escapedMajor: d.reduce((s, t) => s + t.majorDefectsPost, 0),
    escapedMinor: d.reduce((s, t) => s + t.minorDefectsPost, 0),
    firstPassRate: d.length
      ? Math.round((d.filter((t) => t.firstPassAccepted).length / d.length) * 100)
      : null,
    avgFeedback: round1(mean(feedback)),
  };
}

export function tfadByBatch(freshers: MetricsFresher[], batches: MetricsBatch[]) {
  return [...batches]
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
    .map((b) => {
      const values = freshers
        .filter((f) => f.batchId === b.id && f.tfadDays !== null)
        .map((f) => f.tfadDays!);
      const avg = b.isHistorical ? b.baselineTfadDays : round1(mean(values));
      return {
        batchId: b.id,
        batch: b.name,
        isHistorical: b.isHistorical,
        avgTfad: avg,
        medianTfad: b.isHistorical ? b.baselineTfadDays : round1(median(values)),
        n: values.length,
      };
    });
}

/** Baseline = mean of historical (time-based) batches' editable baseline TFAD. */
export function baselineTfad(batches: MetricsBatch[]): number | null {
  return round1(
    mean(
      batches.filter((b) => b.isHistorical && b.baselineTfadDays !== null).map((b) => b.baselineTfadDays!),
    ),
  );
}

/** Stage B simulator score: mean of best scores in B1–B3; null unless all three modules were judged. */
export function stageBScore(f: MetricsFresher): number | null {
  const best = SIM_MODULES.map((m) =>
    Math.max(-1, ...f.simScores.filter((s) => s.module === m).map((s) => s.overall)),
  );
  if (best.some((b) => b < 0)) return null;
  return round1(mean(best));
}

export const OUTCOME_METRICS = {
  composite: "Composite real-client outcome (0–100)",
  feedback: "Average client feedback (1–5)",
  firstPass: "First-pass acceptance rate (%)",
  reviewRounds: "Average review rounds (lower is better)",
} as const;
export type OutcomeMetric = keyof typeof OUTCOME_METRICS;

/**
 * Stage C real-client outcome for one fresher. Composite = 40% first-pass rate, 30% feedback,
 * 20% review rounds (1 round = full marks, 4+ = none), 10% no escaped major defects.
 */
export function stageCOutcome(tasks: MetricsTask[], metric: OutcomeMetric = "composite"): number | null {
  const q = qualityMetrics(tasks);
  if (q.deliverables === 0) return null;
  switch (metric) {
    case "feedback":
      return q.avgFeedback;
    case "firstPass":
      return q.firstPassRate;
    case "reviewRounds":
      return q.avgReviewRounds;
    case "composite": {
      const fp = (q.firstPassRate ?? 0) / 100;
      const fb = q.avgFeedback === null ? 0 : (q.avgFeedback - 1) / 4;
      const rr = q.avgReviewRounds === null ? 0 : 1 - Math.min(Math.max(q.avgReviewRounds - 1, 0), 3) / 3;
      const esc = q.escapedMajor === 0 ? 1 : 0;
      return round1(100 * (0.4 * fp + 0.3 * fb + 0.2 * rr + 0.1 * esc));
    }
  }
}

export function simulatorValidation(
  freshers: MetricsFresher[],
  metric: OutcomeMetric = "composite",
  rules = businessRules,
) {
  const points = freshers
    .map((f) => ({ id: f.id, name: f.name, x: stageBScore(f), y: stageCOutcome(f.tasks, metric) }))
    .filter((p): p is { id: string; name: string; x: number; y: number } => p.x !== null && p.y !== null);
  const n = points.length;
  const enough = n >= rules.validation.minSampleSize;
  const rho = enough
    ? spearman(
        points.map((p) => p.x),
        points.map((p) => p.y),
      )
    : null;
  return {
    points,
    n,
    enough,
    rho: rho === null ? null : Math.round(rho * 1000) / 1000,
    minSampleSize: rules.validation.minSampleSize,
  };
}

/** Funnel: how many freshers have reached each stage (current stage or beyond). */
export function stageFunnel(freshers: MetricsFresher[]) {
  return STAGES.map((stage, i) => ({
    stage,
    reached: freshers.filter((f) => STAGES.indexOf(f.stage) >= i).length,
    current: freshers.filter((f) => f.stage === stage).length,
  }));
}

/** Average calendar days spent per stage (completed stays only, plus ongoing stays up to now). */
export function timePerStage(freshers: MetricsFresher[], now: Date = new Date()) {
  return STAGES.filter((s) => s !== "CUSTOMER_READY").map((stage) => {
    const stays = freshers.flatMap((f) => f.stageHistory.filter((h) => h.stage === stage));
    const days = stays.map((h) => ((h.exitedAt ?? now).getTime() - h.enteredAt.getTime()) / 86_400_000);
    return { stage, avgDays: round1(mean(days)), n: days.length };
  });
}
