"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Clock } from "lucide-react";
import { chooseDomainAction, completeLessonAction, submitQuizAction } from "@/lib/actions/training";
import type { DomainKey } from "@/lib/training/domains";
import type { Lesson, PublicQuestion, QuizResultItem } from "@/lib/training/quiz";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

type Track = "security" | DomainKey;

export function LessonCard({
  track,
  lesson,
  index,
  done,
}: {
  track: Track;
  lesson: Lesson;
  index: number;
  done: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <Card id={`lesson-${lesson.key}`} data-testid={`lesson-${lesson.key}`}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            {done ? (
              <CheckCircle2 className="size-5 text-good" aria-label="Done" />
            ) : (
              <Circle className="size-5 text-ink-muted" aria-label="Not done" />
            )}
            {index + 1}. {lesson.title}
          </CardTitle>
          <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
            <Clock className="size-3.5" aria-hidden /> {lesson.minutes} min
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm leading-relaxed">
        {lesson.body.map((p) => (
          <p key={p.slice(0, 40)}>{p}</p>
        ))}
        <div className="rounded-lg border border-brand-100 bg-brand-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Remember</p>
          <ul className="mt-1 list-disc pl-5">
            {lesson.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
        {!done && (
          <Button
            size="sm"
            variant="secondary"
            className="self-start"
            disabled={pending}
            data-testid={`lesson-done-${lesson.key}`}
            onClick={() =>
              start(async () => {
                const r = await completeLessonAction(track, lesson.key);
                if (!r.ok) setError(r.error);
                else router.refresh();
              })
            }
          >
            {pending ? "Saving…" : "Mark as done"}
          </Button>
        )}
        {error && <Alert tone="bad">{error}</Alert>}
      </CardContent>
    </Card>
  );
}

export function QuizForm({
  track,
  questions,
  locked,
  lockedReason,
  passMark,
  lessonTitles,
}: {
  track: Track;
  questions: PublicQuestion[];
  locked: boolean;
  lockedReason?: string;
  passMark: number;
  lessonTitles: Record<string, string>;
}) {
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
    correct: number;
    total: number;
    items: QuizResultItem[];
    lessonsToReview: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const answered = questions.filter((q) => typeof answers[q.id] === "number").length;

  if (locked)
    return <Alert tone="info">{lockedReason ?? "Finish every lesson above to unlock the quiz."}</Alert>;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await submitQuizAction(track, answers);
          if (!r.ok) return setError(r.error);
          setResult(r.data);
          router.refresh();
        });
      }}
    >
      {questions.map((q, qi) => {
        const item = result?.items.find((i) => i.id === q.id);
        return (
          <fieldset
            key={q.id}
            className="rounded-xl border border-line bg-white p-4"
            data-testid={`q-${q.id}`}
          >
            <legend className="px-1 text-sm font-medium">
              {qi + 1}. {q.prompt}
            </legend>
            <div className="mt-2 flex flex-col gap-1.5">
              {q.options.map((opt, oi) => {
                const chosen = answers[q.id] === oi;
                const isAnswer = item && item.answer === oi;
                return (
                  <label
                    key={opt}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm",
                      chosen ? "border-brand-500 bg-brand-50" : "border-line hover:bg-canvas",
                      item && isAnswer && "border-good bg-good-bg",
                      item && chosen && !item.correct && "border-bad bg-bad-bg",
                    )}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      value={oi}
                      checked={chosen}
                      disabled={Boolean(result)}
                      onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                      className="mt-0.5"
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
            {item && (
              <p className={cn("mt-2 text-xs", item.correct ? "text-good" : "text-bad")}>
                {item.correct ? "Correct. " : "Not quite. "}
                {item.explanation}
              </p>
            )}
          </fieldset>
        );
      })}

      {result ? (
        <div className="flex flex-col gap-3">
          <Alert
            tone={result.passed ? "good" : "warn"}
            title={result.passed ? `Passed: ${result.score}%` : `Not passed yet: ${result.score}%`}
          >
            {result.correct} of {result.total} correct (pass mark {passMark}%).
            {!result.passed && result.lessonsToReview.length > 0 && (
              <> Review: {result.lessonsToReview.map((k) => lessonTitles[k] ?? k).join("; ")}.</>
            )}
          </Alert>
          {!result.passed && (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              onClick={() => {
                setResult(null);
                setAnswers({});
              }}
            >
              Try again
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || answered < questions.length} data-testid="quiz-submit">
            {pending ? "Checking…" : "Submit answers"}
          </Button>
          <span className="text-xs text-ink-muted tabular-nums">
            {answered} of {questions.length} answered · pass mark {passMark}%
          </span>
        </div>
      )}
      {error && <Alert tone="bad">{error}</Alert>}
    </form>
  );
}

export function DomainPicker({
  tracks,
  current,
  locked,
}: {
  tracks: { key: DomainKey; name: string; tagline: string; scenarios: number }[];
  current: DomainKey | null;
  locked: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {tracks.map((t) => {
          const active = current === t.key;
          return (
            <button
              key={t.key}
              type="button"
              disabled={pending || locked || active}
              data-testid={`domain-${t.key}`}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const r = await chooseDomainAction(t.key);
                  if (!r.ok) setError(r.error);
                  else router.push(`/fresher/training/${t.key}`);
                })
              }
              className={cn(
                "flex flex-col items-start gap-1 rounded-xl border p-4 text-left transition-colors",
                active ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:bg-canvas",
                (locked || pending) && !active && "opacity-60",
              )}
              aria-pressed={active}
            >
              <span className="flex w-full items-center justify-between gap-2 font-semibold">
                {t.name}
                {active && (
                  <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-medium text-white">
                    Your track
                  </span>
                )}
              </span>
              <span className="text-sm text-ink-muted">{t.tagline}</span>
              <span className="text-xs text-ink-muted">
                {t.scenarios} linked simulator scenario{t.scenarios === 1 ? "" : "s"}
              </span>
            </button>
          );
        })}
      </div>
      {locked && (
        <p className="text-xs text-ink-muted">
          Pass the security induction first. Your domain is usually set by your project; you can change it
          while you are in Stage A.
        </p>
      )}
      {error && <Alert tone="bad">{error}</Alert>}
    </div>
  );
}

export function TrainingStep({
  n,
  title,
  description,
  status,
  children,
}: {
  n: number;
  title: string;
  description: string;
  status: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>
              Step {n} · {title}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {status}
        </div>
      </CardHeader>
      {children && <CardContent>{children}</CardContent>}
    </Card>
  );
}
