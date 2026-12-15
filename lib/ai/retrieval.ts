import { prisma } from "@/lib/db";
import { embed, toVectorLiteral } from "./embeddings";

export interface CourseHit {
  id: string;
  topic: string;
  title: string;
  content: string;
  meta: { questions: string[]; keyTerms: string[]; followUp: string };
  distance: number;
}

export async function setCourseEmbedding(id: string, text: string) {
  await prisma.$executeRawUnsafe(
    `UPDATE "CourseChunk" SET embedding = $1::vector WHERE id = $2`,
    toVectorLiteral(embed(text)),
    id,
  );
}

export async function setFeedbackEmbedding(id: string, text: string) {
  await prisma.$executeRawUnsafe(
    `UPDATE "ModuleFeedback" SET embedding = $1::vector WHERE id = $2`,
    toVectorLiteral(embed(text)),
    id,
  );
}

/** pgvector cosine search over course material, optionally restricted to a topic. */
export async function searchCourse(
  query: string,
  opts: { topic?: string; k?: number; excludeIds?: string[] } = {},
): Promise<CourseHit[]> {
  const vec = toVectorLiteral(embed(query));
  const exclude = opts.excludeIds ?? [];
  return prisma.$queryRawUnsafe<CourseHit[]>(
    `SELECT id, topic, title, content, meta, (embedding <=> $1::vector) AS distance
       FROM "CourseChunk"
      WHERE embedding IS NOT NULL
        AND ($2::text IS NULL OR topic = $2)
        AND NOT (id = ANY($3::text[]))
      ORDER BY embedding <=> $1::vector
      LIMIT $4`,
    vec,
    opts.topic ?? null,
    exclude,
    opts.k ?? 3,
  );
}

export interface FeedbackHit {
  id: string;
  module: string;
  tip: string;
  usefulness: number;
  batchName: string;
  distance: number;
}

/** pgvector cosine search over alumni tips. */
export async function searchFeedback(query: string, k = 5): Promise<FeedbackHit[]> {
  const vec = toVectorLiteral(embed(query));
  return prisma.$queryRawUnsafe<FeedbackHit[]>(
    `SELECT f.id, f.module, f.tip, f.usefulness, b.name AS "batchName", (f.embedding <=> $1::vector) AS distance
       FROM "ModuleFeedback" f JOIN "Batch" b ON b.id = f."batchId"
      WHERE f.embedding IS NOT NULL AND length(f.tip) > 0
      ORDER BY f.embedding <=> $1::vector
      LIMIT $2`,
    vec,
    k,
  );
}
