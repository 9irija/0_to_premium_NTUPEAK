/**
 * Shared types and scoring for training lessons and quizzes (security induction + domain tracks).
 * Pure and client-safe. Correct answers are stripped with `publicQuestions` before reaching the browser.
 */

export interface Lesson {
  key: string;
  title: string;
  minutes: number;
  body: string[];
  /** Short "do / don't" rules that sum the lesson up. */
  rules: string[];
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  /** Index into `options`. Never sent to the client. */
  answer: number;
  explanation: string;
  lessonKey: string;
}

export type PublicQuestion = Omit<QuizQuestion, "answer" | "explanation">;

export interface QuizResultItem {
  id: string;
  prompt: string;
  chosen: number | null;
  answer: number;
  correct: boolean;
  explanation: string;
  lessonKey: string;
}

export interface QuizResult {
  score: number;
  correct: number;
  total: number;
  passed: boolean;
  items: QuizResultItem[];
}

export function publicQuestions(questions: QuizQuestion[]): PublicQuestion[] {
  return questions.map(({ answer: _a, explanation: _e, ...q }) => q);
}

/** Score answers (question id → chosen option index). Unanswered questions count as wrong. */
export function scoreQuiz(
  questions: QuizQuestion[],
  answers: Record<string, number | null | undefined>,
  passMark: number,
): QuizResult {
  const items = questions.map((q) => {
    const raw = answers[q.id];
    const chosen = typeof raw === "number" && raw >= 0 && raw < q.options.length ? raw : null;
    return {
      id: q.id,
      prompt: q.prompt,
      chosen,
      answer: q.answer,
      correct: chosen === q.answer,
      explanation: q.explanation,
      lessonKey: q.lessonKey,
    };
  });
  const correct = items.filter((i) => i.correct).length;
  const score = questions.length ? Math.round((correct / questions.length) * 100) : 0;
  return { score, correct, total: questions.length, passed: score >= passMark, items };
}

/** Lesson keys whose questions were answered wrongly: "review these before retrying". */
export function lessonsToReview(result: QuizResult): string[] {
  return [...new Set(result.items.filter((i) => !i.correct).map((i) => i.lessonKey))];
}
