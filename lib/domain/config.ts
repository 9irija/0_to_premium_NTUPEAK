/**
 * ALL business rules live here: thresholds, grade bands, pass rules, gates.
 * Change a number here and every page, judge and test follows.
 * Covered by tests/unit/domain.test.ts.
 */

export const RUBRIC_LEVELS = ["Underprepared", "Developing", "Proficient", "Exemplary"] as const;
export type RubricLevel = (typeof RUBRIC_LEVELS)[number];

export const STAGES = ["A", "B", "C1", "C2", "C3", "CUSTOMER_READY"] as const;
export type StageId = (typeof STAGES)[number];

export const STAGE_LABELS: Record<StageId, string> = {
  A: "Stage A · Foundation",
  B: "Stage B · AI Simulator",
  C1: "Stage C1 · Shadow",
  C2: "Stage C2 · Co-Lead",
  C3: "Stage C3 · Lead",
  CUSTOMER_READY: "Customer-Ready",
};

export const SIM_MODULES = ["B1", "B2", "B3"] as const;
export type SimModule = (typeof SIM_MODULES)[number];

export const SIM_MODULE_LABELS: Record<SimModule, string> = {
  B1: "B1 Easy · responsive & cooperative",
  B2: "B2 Intermediate · responsive, uncooperative",
  B3: "B3 Difficult · unresponsive & uncooperative",
};

/** Modules freshers rate in the alumni feedback loop. */
export const FEEDBACK_MODULES = ["A", "B1", "B2", "B3", "C1", "C2", "C3"] as const;

export const businessRules = {
  /** Grade bands: first band whose minimum the score reaches. A+ ≥ 93, A ≥ 86, B ≥ 72, C < 72, D < 50. */
  gradeBands: [
    { grade: "A+", min: 93 },
    { grade: "A", min: 86 },
    { grade: "B", min: 72 },
    { grade: "C", min: 50 },
    { grade: "D", min: 0 },
  ],
  /** Grades that count towards the consecutive-C at-risk alert (C or worse). */
  atRiskGrades: ["C", "D"],
  /** Two consecutive C grades trigger a mentor alert (an at-risk flag only). */
  consecutiveLowGradesForAlert: 2,
  /** Days in one stage before a fresher is flagged as stalled. */
  stalledAfterDays: 30,

  /** Score → rubric level (minimum score for each level). */
  levelBands: [
    { level: "Exemplary" as RubricLevel, min: 86 },
    { level: "Proficient" as RubricLevel, min: 72 },
    { level: "Developing" as RubricLevel, min: 50 },
    { level: "Underprepared" as RubricLevel, min: 0 },
  ],

  /** Every rubric is marked out of 240; scores are kept as percentages (marks / 240). */
  rubricTotalMarks: 240,
  /**
   * Pass rule: grade B or better. That means at least 72% (172.8 of 240 marks) and no competency
   * "Underprepared". An Underprepared competency caps the grade at C, so grade and pass always agree.
   */
  stageBPass: {
    minOverall: 72,
    forbiddenLevel: "Underprepared" as RubricLevel,
    gradeCapIfForbidden: "C",
  },
  /** Stage A viva uses the same rule. */
  vivaPass: {
    minOverall: 72,
    forbiddenLevel: "Underprepared" as RubricLevel,
    gradeCapIfForbidden: "C",
  },
  /** Viva length: one question per topic, plus adaptive follow-ups. */
  viva: {
    /** Six topics, equally weighted: 40 of 240 marks each, the same shape as the simulator rubric. */
    topics: [
      "Company policy",
      "Core concepts",
      "AI literacy",
      "Soft skills",
      "Security awareness",
      "Professional ownership",
    ],
    followUpBelowScore: 60,
    maxFollowUpsPerTopic: 1,
  },

  /** Customer-ready definition (Stage C exit). */
  customerReady: {
    minStageCTasks: 3,
    minLeadTasks: 1,
    maxReviewRounds: 2,
    maxEscapedMajorDefects: 0,
    minPositiveFeedback: 4,
  },

  /** TFAD acceptance definition: accepted, ≤ 2 review rounds, no major issue reaching the client. */
  tfad: {
    maxReviewRounds: 2,
    maxMajorDefectsPost: 0,
    /** Shadow tasks are not the fresher's own deliverable. */
    eligibleTaskTypes: ["CO_LEAD", "LEAD"] as const,
    /** Public holidays (YYYY-MM-DD) excluded from working days. */
    holidays: [
      "2026-01-01",
      "2026-02-16",
      "2026-02-17",
      "2026-02-18",
      "2026-04-30",
      "2026-05-01",
      "2026-09-02",
    ],
  },

  /** Judging. */
  judging: {
    /** Flag a multi-model panel for mentor review when any competency differs by more than this. */
    panelDisagreementThreshold: 15,
    /** Weight of deterministic checks when blending with an LLM judge score. */
    deterministicBlendWeight: 0.5,
    /** Explain-it check: fraction of 5-word shingles shared with the AI output that counts as pasted. */
    pastedOverlapThreshold: 0.45,
    explainMinWords: 12,
  },

  /** Simulated clock. */
  clock: {
    minutesPerFresherMessage: 10,
  },

  /** Simulator validation chart. */
  validation: {
    minSampleSize: 5,
  },

  /** Stage A training: security induction first (gates the viva and simulator), then one domain track. */
  training: {
    securityPassMark: 80,
    domainQuizPassMark: 75,
    /** Security induction must be passed before these can start. */
    securityGates: ["viva", "simulator"] as const,
  },
} as const;

export type BusinessRules = typeof businessRules;
