"use client";

import { useState, useTransition } from "react";
import { askAlumniAction } from "@/lib/actions/alumni";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

type Answer = {
  q: string;
  answer: string;
  citations: { n: number; module: string; batch: string; tip: string; usefulness: number }[];
};

export function AskAlumni() {
  const [q, setQ] = useState("");
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const question = q.trim();
          if (!question) return;
          start(async () => {
            setError(null);
            const r = await askAlumniAction(question);
            if (r.ok) {
              setAnswers((a) => [{ q: question, ...r.data }, ...a]);
              setQ("");
            } else setError(r.error);
          });
        }}
      >
        <label htmlFor="ask" className="sr-only">
          Your question
        </label>
        <Input
          id="ask"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. How do I handle the B3 client who wants it fixed today?"
          data-testid="ask-alumni"
        />
        <Button type="submit" disabled={pending}>
          {pending ? "…" : "Ask"}
        </Button>
      </form>
      {error && <Alert tone="bad">{error}</Alert>}
      {answers.length === 0 && (
        <p className="text-sm text-ink-muted">
          Try: &ldquo;scope changes in B2&rdquo;, &ldquo;how to prepare for the viva&rdquo;, &ldquo;fewer
          review rounds&rdquo;.
        </p>
      )}
      {answers.map((a, i) => (
        <div key={i} className="rounded-lg border border-line p-3 text-sm" data-testid="alumni-answer">
          <p className="font-medium">{a.q}</p>
          <p className="mt-1 whitespace-pre-wrap">{a.answer}</p>
          {a.citations.length > 0 && (
            <ol className="mt-2 flex flex-col gap-1 border-t border-line pt-2 text-xs text-ink-muted">
              {a.citations.map((c) => (
                <li key={c.n}>
                  [{c.n}] {c.batch} · module {c.module} · rated {c.usefulness}/5: &ldquo;{c.tip}&rdquo;
                </li>
              ))}
            </ol>
          )}
        </div>
      ))}
    </div>
  );
}
