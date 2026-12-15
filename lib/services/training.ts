import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { businessRules } from "@/lib/domain/config";
import type { TrainingSnapshot } from "@/lib/domain/gates";
import { DOMAINS, getDomain, isDomainKey, lessonId, quizId, type DomainKey } from "@/lib/training/domains";
import { scoreQuiz, type QuizResult } from "@/lib/training/quiz";
import { SECURITY_LESSONS, SECURITY_QUIZ } from "@/lib/training/security";
import { audit } from "./audit";

export class TrainingError extends Error {
  name = "TrainingError";
}

type Track = "security" | DomainKey;

export interface TrainingState {
  securityLessonsDone: string[];
  securityPassed: boolean;
  securityBest: number | null;
  securityAttempts: number;
  domain: DomainKey | null;
  domainLessonsDone: string[];
  domainQuizPassed: boolean;
  domainBest: number | null;
  domainAttempts: number;
}

export async function getTrainingState(userId: string): Promise<TrainingState> {
  const [user, lessons, attempts] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { domain: true } }),
    prisma.lessonProgress.findMany({ where: { userId }, select: { lessonId: true } }),
    prisma.quizAttempt.findMany({ where: { userId }, select: { quizId: true, score: true, passed: true } }),
  ]);
  const done = new Set(lessons.map((l) => l.lessonId));
  const domain = isDomainKey(user.domain) ? user.domain : null;
  const forQuiz = (id: string) => attempts.filter((a) => a.quizId === id);
  const best = (xs: { score: number }[]) => (xs.length ? Math.max(...xs.map((x) => x.score)) : null);
  const sec = forQuiz(quizId("security"));
  const dom = domain ? forQuiz(quizId(domain)) : [];
  return {
    securityLessonsDone: SECURITY_LESSONS.filter((l) => done.has(lessonId("security", l.key))).map(
      (l) => l.key,
    ),
    securityPassed: sec.some((a) => a.passed),
    securityBest: best(sec),
    securityAttempts: sec.length,
    domain,
    domainLessonsDone: domain
      ? getDomain(domain)!
          .lessons.filter((l) => done.has(lessonId(domain, l.key)))
          .map((l) => l.key)
      : [],
    domainQuizPassed: dom.some((a) => a.passed),
    domainBest: best(dom),
    domainAttempts: dom.length,
  };
}

export function toTrainingSnapshot(t: TrainingState): TrainingSnapshot {
  const track = getDomain(t.domain);
  return {
    securityPassed: t.securityPassed,
    securityScore: t.securityBest,
    domain: t.domain,
    domainName: track?.name ?? null,
    domainLessonsDone: t.domainLessonsDone.length,
    domainLessonsTotal: track?.lessons.length ?? 0,
    domainQuizPassed: t.domainQuizPassed,
  };
}

export async function isSecurityPassed(userId: string): Promise<boolean> {
  const n = await prisma.quizAttempt.count({ where: { userId, quizId: quizId("security"), passed: true } });
  return n > 0;
}

/** Security induction gates the viva and the simulator. */
export async function assertSecurityPassed(userId: string) {
  if (!(await isSecurityPassed(userId)))
    throw new TrainingError("Complete the corporate security induction first (Training → Security).");
}

function lessonsFor(track: Track) {
  return track === "security" ? SECURITY_LESSONS : (getDomain(track)?.lessons ?? []);
}

async function assertTrackAllowed(userId: string, track: Track) {
  if (track === "security") return;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { domain: true } });
  if (user.domain !== track) throw new TrainingError("Choose this domain track first.");
  if (!(await isSecurityPassed(userId)))
    throw new TrainingError("Pass the security induction before starting a domain track.");
}

export async function completeLesson(userId: string, track: Track, lessonKey: string) {
  if (track !== "security" && !isDomainKey(track)) throw new TrainingError("Unknown training track.");
  if (!lessonsFor(track).some((l) => l.key === lessonKey)) throw new TrainingError("Unknown lesson.");
  await assertTrackAllowed(userId, track);
  const id = lessonId(track, lessonKey);
  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId: id } },
    create: { userId, lessonId: id },
    update: {},
  });
  return id;
}

export async function chooseDomain(userId: string, domain: string) {
  if (!isDomainKey(domain)) throw new TrainingError("Unknown domain.");
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { domain: true, stage: true },
  });
  if (user.stage !== "A" && user.domain)
    throw new TrainingError("Your domain track is fixed after Stage A. Ask your mentor to change it.");
  if (!(await isSecurityPassed(userId)))
    throw new TrainingError("Pass the security induction before choosing a domain track.");
  if (user.domain === domain) return domain;
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { domain } });
    await audit(tx, {
      actorId: userId,
      action: "training.domain_chosen",
      entityType: "User",
      entityId: userId,
      before: { domain: user.domain },
      after: { domain },
    });
  });
  return domain;
}

/** Score a quiz on the server (answers never reach the browser before submission) and record the attempt. */
export async function submitQuiz(
  userId: string,
  track: Track,
  answers: Record<string, number | null>,
): Promise<QuizResult & { lessonsToReview: string[] }> {
  if (track !== "security" && !isDomainKey(track)) throw new TrainingError("Unknown training track.");
  await assertTrackAllowed(userId, track);
  const lessons = lessonsFor(track);
  const done = await prisma.lessonProgress.count({
    where: { userId, lessonId: { in: lessons.map((l) => lessonId(track, l.key)) } },
  });
  if (done < lessons.length)
    throw new TrainingError("Read and mark every lesson as done before taking the quiz.");

  const questions = track === "security" ? SECURITY_QUIZ : getDomain(track)!.quiz;
  const passMark =
    track === "security"
      ? businessRules.training.securityPassMark
      : businessRules.training.domainQuizPassMark;
  const result = scoreQuiz(questions, answers, passMark);
  await prisma.$transaction(async (tx) => {
    const attempt = await tx.quizAttempt.create({
      data: {
        userId,
        quizId: quizId(track),
        score: result.score,
        passed: result.passed,
        answers: answers as Prisma.InputJsonValue,
      },
    });
    await audit(tx, {
      actorId: userId,
      action: "training.quiz_submitted",
      entityType: "QuizAttempt",
      entityId: attempt.id,
      after: { quiz: quizId(track), score: result.score, passed: result.passed },
    });
  });
  const review = [...new Set(result.items.filter((i) => !i.correct).map((i) => i.lessonKey))];
  return { ...result, lessonsToReview: review };
}

/** Training overview for mentor screens. */
export async function trainingSummary(userId: string) {
  const t = await getTrainingState(userId);
  return { ...toTrainingSnapshot(t), securityAttempts: t.securityAttempts, domainBest: t.domainBest };
}

export const TRAINING_TRACKS = DOMAINS.map((d) => ({ key: d.key, name: d.name, tagline: d.tagline }));
