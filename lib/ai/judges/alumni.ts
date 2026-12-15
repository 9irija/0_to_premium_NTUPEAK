import type { FeedbackHit } from "../retrieval";
import { getLLM, type LLM } from "../llm";
import { renderPrompt } from "../prompts";

export function mockAlumniAnswer(question: string, tips: FeedbackHit[]): string {
  if (tips.length === 0)
    return "Previous batches haven't left tips on this yet. Ask your mentor, and add your own tip when you finish the stage!";
  const lines = tips.slice(0, 3).map((t, i) => `[${i + 1}] (${t.module}, ${t.batchName}) ${t.tip}`);
  return `Here's what previous batches said about "${question.slice(0, 80)}":\n${lines.join("\n")}`;
}

export async function answerFromAlumni(
  question: string,
  tips: FeedbackHit[],
  userId?: string,
  llm: LLM = getLLM(),
) {
  const { text } = renderPrompt("alumni-answer", {
    tips:
      tips
        .map((t, i) => `[${i + 1}] (${t.module}, ${t.batchName}, usefulness ${t.usefulness}/5) ${t.tip}`)
        .join("\n") || "(none)",
    question,
  });
  return llm.text({
    task: "alumni-answer",
    system: text,
    messages: [{ role: "user", content: question }],
    userId,
    mock: () => mockAlumniAnswer(question, tips),
  });
}
