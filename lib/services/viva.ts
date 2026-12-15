import type { Prisma } from "@prisma/client";
import { assertSecurityPassed } from "./training";
import { prisma } from "@/lib/db";
import { businessRules } from "@/lib/domain/config";
import {
  evaluateVivaAnswer,
  generateVivaQuestion,
  needsFollowUp,
  scoreViva,
  type VivaChunk,
  type VivaTurn,
} from "@/lib/ai/judges/viva";
import { searchCourse } from "@/lib/ai/retrieval";
import { audit } from "./audit";

export class VivaError extends Error {}

/** Retrieve course material for a topic with pgvector, avoiding chunks already used in this viva. */
async function pickChunk(topic: string, used: string[], attempt: number): Promise<VivaChunk> {
  const hits = await searchCourse(`${topic} key principles and practical examples`, {
    topic,
    k: 4,
    excludeIds: used,
  });
  const pool = hits.length ? hits : await searchCourse(topic, { topic, k: 4 });
  const chunk = pool[attempt % Math.max(1, pool.length)];
  if (!chunk) throw new VivaError(`No course material for "${topic}". Run the seed.`);
  return chunk;
}

export async function startViva(userId: string) {
  await assertSecurityPassed(userId);
  const active = await prisma.vivaSession.findFirst({ where: { userId, status: "ACTIVE" } });
  if (active) return active.id;
  const attempts = await prisma.vivaSession.count({ where: { userId } });
  const topic = businessRules.viva.topics[0]!;
  const chunk = await pickChunk(topic, [], attempts);
  const question = await generateVivaQuestion({ chunk, previous: [], attempt: attempts, userId });
  const turn: VivaTurn = { id: "t1", topic, question, chunkIds: [chunk.id], isFollowUp: false };
  const v = await prisma.vivaSession.create({
    data: { userId, turns: [turn] as unknown as Prisma.InputJsonValue },
  });
  return v.id;
}

/** Answer the current question; the examiner scores it, then asks an adaptive follow-up or moves to the next topic. */
export async function answerViva(userId: string, vivaId: string, answer: string) {
  const text = answer.trim();
  if (!text) throw new VivaError("Please answer the question (the viva cannot be skipped).");
  const v = await prisma.vivaSession.findUnique({ where: { id: vivaId } });
  if (!v || v.userId !== userId) throw new VivaError("Viva not found.");
  if (v.status !== "ACTIVE") throw new VivaError("This viva is finished.");
  const turns = v.turns as unknown as VivaTurn[];
  const current = turns[turns.length - 1]!;
  const chunks = await prisma.courseChunk.findMany({
    where: { id: { in: current.chunkIds } },
    select: { id: true, topic: true, title: true, content: true, meta: true },
  });
  const chunk = chunks[0] as unknown as VivaChunk;
  const evalResult = await evaluateVivaAnswer({ chunk, question: current.question, answer: text, userId });
  const answered: VivaTurn = {
    ...current,
    answer: text,
    score: evalResult.score,
    rationale: evalResult.rationale,
    evidence: evalResult.evidence,
  };
  const all = [...turns.slice(0, -1), answered];
  const attempts = await prisma.vivaSession.count({ where: { userId } });

  let next: VivaTurn | null = null;
  if (needsFollowUp(all, answered)) {
    const question = await generateVivaQuestion({
      chunk,
      previous: all.map((t) => t.question),
      followUpOf: answered,
      attempt: attempts,
      userId,
    });
    next = {
      id: `t${all.length + 1}`,
      topic: answered.topic,
      question,
      chunkIds: [chunk.id],
      isFollowUp: true,
    };
  } else {
    const topics = businessRules.viva.topics;
    const nextTopic = topics[topics.indexOf(answered.topic as (typeof topics)[number]) + 1];
    if (nextTopic) {
      const nextChunk = await pickChunk(
        nextTopic,
        all.flatMap((t) => t.chunkIds),
        attempts,
      );
      const question = await generateVivaQuestion({
        chunk: nextChunk,
        previous: all.map((t) => t.question),
        attempt: attempts,
        userId,
      });
      next = {
        id: `t${all.length + 1}`,
        topic: nextTopic,
        question,
        chunkIds: [nextChunk.id],
        isFollowUp: false,
      };
    }
  }

  if (next) {
    await prisma.vivaSession.update({
      where: { id: vivaId },
      data: { turns: [...all, next] as unknown as Prisma.InputJsonValue },
    });
    return { done: false as const, lastScore: evalResult.score, followUp: next.isFollowUp };
  }

  const result = scoreViva(all);
  const j = await prisma.$transaction(async (tx) => {
    await tx.vivaSession.update({
      where: { id: vivaId },
      data: { turns: all as unknown as Prisma.InputJsonValue, status: "COMPLETED", completedAt: new Date() },
    });
    const j = await tx.judgement.create({
      data: {
        vivaId,
        userId,
        module: "A",
        judgeModel: `${evalResult.model} · viva-evaluate.v1`,
        competencies: result.competencies as unknown as Prisma.InputJsonValue,
        originalCompetencies: result.competencies as unknown as Prisma.InputJsonValue,
        overallScore: result.overall,
        originalOverall: result.overall,
        grade: result.grade,
        passed: result.passed,
        deterministic: { questions: all.length, followUps: all.filter((t) => t.isFollowUp).length },
      },
    });
    await audit(tx, {
      actorId: userId,
      action: "viva.judged",
      entityType: "Judgement",
      entityId: j.id,
      after: { overall: result.overall, grade: result.grade, passed: result.passed },
    });
    return j;
  });
  return {
    done: true as const,
    judgementId: j.id,
    passed: result.passed,
    overall: result.overall,
    grade: result.grade,
  };
}
