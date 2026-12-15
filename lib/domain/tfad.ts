import { businessRules } from "./config";

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Working days (Mon–Fri, excluding configured holidays) from start to end.
 * The start day counts as day 0, so a deliverable accepted the next working day is 1.
 */
export function workingDaysBetween(
  start: Date,
  end: Date,
  holidays: readonly string[] = businessRules.tfad.holidays,
): number {
  const s = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const e = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  if (e <= s) return 0;
  const holidaySet = new Set(holidays);
  let days = 0;
  const cur = new Date(s);
  while (cur < e) {
    cur.setUTCDate(cur.getUTCDate() + 1);
    const dow = cur.getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidaySet.has(isoDay(cur))) days++;
  }
  return days;
}

export interface TfadTask {
  id: string;
  type: "SHADOW" | "CO_LEAD" | "LEAD";
  deliveredDate: Date | null;
  accepted: boolean;
  reviewRounds: number;
  majorDefectsPost: number;
}

/** A deliverable meets the acceptance definition: accepted, ≤ 2 review rounds, no major issue reaching the client. */
export function meetsAcceptance(task: TfadTask, rules = businessRules): boolean {
  return (
    (rules.tfad.eligibleTaskTypes as readonly string[]).includes(task.type) &&
    task.deliveredDate !== null &&
    task.accepted &&
    task.reviewRounds <= rules.tfad.maxReviewRounds &&
    task.majorDefectsPost <= rules.tfad.maxMajorDefectsPost
  );
}

/** TFAD: working days from start date to the first deliverable that meets the acceptance definition. */
export function computeTfad(
  startDate: Date | null,
  tasks: TfadTask[],
  rules = businessRules,
): { days: number; taskId: string } | null {
  if (!startDate) return null;
  const first = tasks
    .filter((t) => meetsAcceptance(t, rules))
    .sort((a, b) => a.deliveredDate!.getTime() - b.deliveredDate!.getTime())[0];
  if (!first) return null;
  return { days: workingDaysBetween(startDate, first.deliveredDate!, rules.tfad.holidays), taskId: first.id };
}
