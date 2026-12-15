import { businessRules, SIM_MODULES, STAGES, type StageId } from "./config";
import { hasConsecutiveLowGrades } from "./grading";
import { meetsAcceptance, type TfadTask } from "./tfad";

export interface SnapshotJudgement {
  module: string;
  passed: boolean;
  valid: boolean;
  grade: string;
  overallScore: number;
  createdAt: Date;
}

export interface SnapshotTask extends TfadTask {
  title: string;
  clientFeedbackScore: number | null;
  moreWorkGiven: boolean;
  firstPassAccepted: boolean;
  hasEvidencePack: boolean;
}

export interface FresherSnapshot {
  stage: StageId;
  stageEnteredAt: Date;
  judgements: SnapshotJudgement[];
  evidencePacks: { status: string; sessionId: string | null; stageCTaskId: string | null }[];
  explainChecks: { status: string }[];
  tasks: SnapshotTask[];
  /** Stage A training state. Missing means "not started". */
  training?: TrainingSnapshot;
}

export interface TrainingSnapshot {
  securityPassed: boolean;
  securityScore: number | null;
  domain: string | null;
  domainName: string | null;
  domainLessonsDone: number;
  domainLessonsTotal: number;
  domainQuizPassed: boolean;
}

export function securityPassed(s: Pick<FresherSnapshot, "training">): boolean {
  return Boolean(s.training?.securityPassed);
}

export function domainTrackComplete(s: Pick<FresherSnapshot, "training">): boolean {
  const t = s.training;
  return Boolean(
    t?.domain &&
    t.domainLessonsTotal > 0 &&
    t.domainLessonsDone >= t.domainLessonsTotal &&
    t.domainQuizPassed,
  );
}

export interface Criterion {
  id: string;
  label: string;
  met: boolean;
  detail: string;
}

export function nextStage(stage: StageId): StageId | null {
  const i = STAGES.indexOf(stage);
  return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1]! : null;
}

function bestPassed(s: FresherSnapshot, module: string) {
  return s.judgements
    .filter((j) => j.module === module && j.valid && j.passed)
    .sort((a, b) => b.overallScore - a.overallScore)[0];
}

export function vivaPassed(s: FresherSnapshot): boolean {
  return Boolean(bestPassed(s, "A"));
}

export function stageBPassed(s: FresherSnapshot): boolean {
  return SIM_MODULES.every((m) => Boolean(bestPassed(s, m)));
}

export function explainPassed(s: FresherSnapshot): boolean {
  return s.explainChecks.some((c) => c.status === "PASSED");
}

const delivering = (t: SnapshotTask) => t.type !== "SHADOW" && t.deliveredDate !== null;

/** The six customer-ready criteria (Stage C exit), each with live status. */
export function customerReadyCriteria(s: FresherSnapshot, rules = businessRules): Criterion[] {
  const cr = rules.customerReady;
  const delivered = s.tasks.filter(delivering);
  const leads = s.tasks.filter((t) => t.type === "LEAD" && t.deliveredDate !== null && t.accepted);
  const stageCTasks = s.tasks.filter((t) => t.deliveredDate !== null);
  const maxRounds = delivered.length ? Math.max(...delivered.map((t) => t.reviewRounds)) : null;
  const escaped = delivered.reduce((sum, t) => sum + t.majorDefectsPost, 0);
  const latestLead = [...leads].sort((a, b) => b.deliveredDate!.getTime() - a.deliveredDate!.getTime())[0];
  const consistent = delivered.length > 0 && delivered.every((t) => meetsAcceptance(t, rules));

  return [
    {
      id: "passed-stage-b",
      label: "Passed Stage B (B1, B2 and B3)",
      met: stageBPassed(s),
      detail: SIM_MODULES.map((m) => `${m}: ${bestPassed(s, m) ? "passed" : "not yet"}`).join(" · "),
    },
    {
      id: "end-to-end-case",
      label: "Handled a client case end to end, with consistent quality across several tasks",
      met: leads.length >= cr.minLeadTasks && stageCTasks.length >= cr.minStageCTasks && consistent,
      detail: `${leads.length} accepted lead task(s), ${stageCTasks.length} Stage C task(s) delivered (need ${cr.minLeadTasks} lead and ${cr.minStageCTasks} total, all meeting acceptance)`,
    },
    {
      id: "review-rounds",
      label: `${cr.maxReviewRounds} or fewer review rounds per deliverable`,
      met: maxRounds !== null && maxRounds <= cr.maxReviewRounds,
      detail:
        maxRounds === null ? "No deliverables yet" : `Highest review rounds on a deliverable: ${maxRounds}`,
    },
    {
      id: "zero-escaped-major",
      label: "Zero major errors reaching the client",
      met: delivered.length > 0 && escaped <= cr.maxEscapedMajorDefects,
      detail:
        delivered.length === 0 ? "No deliverables yet" : `${escaped} major defect(s) escaped to the client`,
    },
    {
      id: "explain-it",
      label: "Can explain AI-assisted output in their own words (explain-it check passed)",
      met: explainPassed(s),
      detail: `${s.explainChecks.filter((c) => c.status === "PASSED").length} passed, ${s.explainChecks.filter((c) => c.status === "FLAGGED").length} flagged`,
    },
    {
      id: "client-feedback",
      label: "Positive client feedback, and the client is willing to give more work",
      met: Boolean(
        latestLead &&
        (latestLead.clientFeedbackScore ?? 0) >= cr.minPositiveFeedback &&
        latestLead.moreWorkGiven,
      ),
      detail: latestLead
        ? `Latest lead task: feedback ${latestLead.clientFeedbackScore ?? "–"}/5, more work: ${latestLead.moreWorkGiven ? "yes" : "no"}`
        : "No accepted lead task yet",
    },
  ];
}

/** Criteria to advance from the fresher's current stage to the next one. Mentor approval is always required on top. */
export function advancementCriteria(s: FresherSnapshot, rules = businessRules): Criterion[] {
  const tasks = (type: SnapshotTask["type"]) =>
    s.tasks.filter((t) => t.type === type && t.deliveredDate !== null);
  switch (s.stage) {
    case "A":
      return [
        {
          id: "security",
          label: `Passed the corporate security induction (quiz ≥ ${rules.training.securityPassMark}%)`,
          met: securityPassed(s),
          detail: securityPassed(s)
            ? `Passed with ${s.training?.securityScore ?? "–"}%`
            : "Security induction not passed yet",
        },
        {
          id: "domain-track",
          label: "Completed a domain training track (all lessons + knowledge check)",
          met: domainTrackComplete(s),
          detail: s.training?.domain
            ? `${s.training.domainName}: ${s.training.domainLessonsDone}/${s.training.domainLessonsTotal} lessons, knowledge check ${s.training.domainQuizPassed ? "passed" : "not passed"}`
            : "No domain track chosen yet",
        },
        {
          id: "viva",
          label: "Passed the Stage A AI viva (score > 75, no competency Underprepared)",
          met: vivaPassed(s),
          detail: bestPassed(s, "A")
            ? `Best viva: ${bestPassed(s, "A")!.overallScore} (${bestPassed(s, "A")!.grade})`
            : "Viva not passed yet",
        },
      ];
    case "B": {
      const simPacks = s.evidencePacks.filter(
        (p) => p.sessionId && (p.status === "SUBMITTED" || p.status === "APPROVED"),
      );
      return [
        customerReadyCriteria(s, rules)[0]!,
        {
          id: "sim-evidence",
          label: "Evidence pack submitted for simulator tasks",
          met: simPacks.length >= SIM_MODULES.length,
          detail: `${simPacks.length} of ${SIM_MODULES.length} simulator evidence packs submitted`,
        },
        {
          id: "explain-it",
          label: "Passed at least one explain-it check",
          met: explainPassed(s),
          detail: explainPassed(s) ? "Passed" : "Not yet",
        },
      ];
    }
    case "C1": {
      const shadow = tasks("SHADOW");
      return [
        {
          id: "shadow-task",
          label: "Shadowed at least one real client task, with an evidence pack",
          met: shadow.some((t) => t.hasEvidencePack),
          detail: `${shadow.length} shadow task(s), ${shadow.filter((t) => t.hasEvidencePack).length} with evidence pack`,
        },
      ];
    }
    case "C2": {
      const co = tasks("CO_LEAD");
      return [
        {
          id: "co-lead-accepted",
          label: "Co-led a deliverable accepted with ≤ 2 review rounds and no escaped major defect",
          met: co.some((t) => meetsAcceptance(t, rules)),
          detail: `${co.filter((t) => meetsAcceptance(t, rules)).length} of ${co.length} co-lead task(s) meet acceptance`,
        },
        {
          id: "co-lead-evidence",
          label: "Evidence pack for every co-lead deliverable",
          met: co.length > 0 && co.every((t) => t.hasEvidencePack),
          detail: `${co.filter((t) => t.hasEvidencePack).length} of ${co.length} have evidence packs`,
        },
      ];
    }
    case "C3":
      return customerReadyCriteria(s, rules);
    case "CUSTOMER_READY":
      return [];
  }
}

export function readiness(s: FresherSnapshot, rules = businessRules) {
  const criteria = advancementCriteria(s, rules);
  return {
    stage: s.stage,
    next: nextStage(s.stage),
    criteria,
    allMet: criteria.length > 0 && criteria.every((c) => c.met),
  };
}

export interface Alert {
  kind: "consecutive-low-grades" | "stalled";
  message: string;
}

/** At-risk flags for mentors. The app never terminates anyone; these are prompts to help. */
export function alertsFor(s: FresherSnapshot, now: Date = new Date(), rules = businessRules): Alert[] {
  const alerts: Alert[] = [];
  const grades = [...s.judgements]
    .filter((j) => j.valid)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((j) => j.grade);
  if (hasConsecutiveLowGrades(grades, rules)) {
    alerts.push({
      kind: "consecutive-low-grades",
      message: `Last ${rules.consecutiveLowGradesForAlert} grades were C or below (${grades.slice(-rules.consecutiveLowGradesForAlert).join(", ")})`,
    });
  }
  const days = Math.floor((now.getTime() - s.stageEnteredAt.getTime()) / 86_400_000);
  if (s.stage !== "CUSTOMER_READY" && days > rules.stalledAfterDays) {
    alerts.push({
      kind: "stalled",
      message: `${days} days in ${s.stage} (threshold ${rules.stalledAfterDays})`,
    });
  }
  return alerts;
}
