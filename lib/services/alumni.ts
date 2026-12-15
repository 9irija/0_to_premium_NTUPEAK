import { prisma } from "@/lib/db";
import { FEEDBACK_MODULES } from "@/lib/domain/config";
import { answerFromAlumni } from "@/lib/ai/judges/alumni";
import { searchFeedback, setFeedbackEmbedding } from "@/lib/ai/retrieval";

export class FeedbackError extends Error {}

export async function submitFeedback(userId: string, module: string, usefulness: number, tip: string) {
  if (!(FEEDBACK_MODULES as readonly string[]).includes(module)) throw new FeedbackError("Unknown module.");
  if (!Number.isInteger(usefulness) || usefulness < 1 || usefulness > 5)
    throw new FeedbackError("Usefulness must be 1 to 5.");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.batchId) throw new FeedbackError("You are not in a batch.");
  const fb = await prisma.moduleFeedback.upsert({
    where: { userId_module: { userId, module } },
    create: { userId, batchId: user.batchId, module, usefulness, tip: tip.trim().slice(0, 1000) },
    update: { usefulness, tip: tip.trim().slice(0, 1000) },
  });
  await setFeedbackEmbedding(fb.id, `${module} ${tip}`);
  return fb;
}

/** "Ask previous batches": retrieve tips with pgvector and answer with citations. */
export async function askAlumni(userId: string, question: string) {
  if (question.trim().length < 3) throw new FeedbackError("Ask a question.");
  const hits = (await searchFeedback(question, 5)).filter((h) => h.distance < 0.95);
  const answer = await answerFromAlumni(question.trim(), hits, userId);
  return {
    answer: answer.value,
    citations: hits.map((h, i) => ({
      n: i + 1,
      module: h.module,
      batch: h.batchName,
      tip: h.tip,
      usefulness: h.usefulness,
    })),
  };
}
