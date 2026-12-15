"use client";

import { useState, useTransition } from "react";
import { submitFeedbackAction } from "@/lib/actions/alumni";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

export function FeedbackForm({
  module,
  usefulness,
  tip,
}: {
  module: string;
  usefulness: number | null;
  tip: string;
}) {
  const [score, setScore] = useState<number | null>(usefulness);
  const [text, setText] = useState(tip);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="rounded-lg border border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!score) return setMsg("Pick a usefulness rating.");
        start(async () => {
          const r = await submitFeedbackAction(module, score, text);
          setMsg(r.ok ? "Saved. Thank you!" : r.error);
        });
      }}
    >
      <fieldset>
        <legend className="text-sm font-medium">Module {module}: how useful was it?</legend>
        <div className="mt-1 flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-sm ${score === n ? "border-brand-500 bg-brand-50 font-semibold" : "border-line"}`}
            >
              <input
                type="radio"
                name={`u-${module}`}
                value={n}
                checked={score === n}
                onChange={() => setScore(n)}
                className="sr-only"
              />
              {n}
            </label>
          ))}
          <span className="ml-2 self-center text-xs text-ink-muted">1 = not useful, 5 = very useful</span>
        </div>
      </fieldset>
      <label htmlFor={`tip-${module}`} className="mt-2 block text-sm">
        Tip for the next batch
      </label>
      <div className="mt-1 flex gap-2">
        <Input
          id={`tip-${module}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What do you wish you'd known?"
        />
        <Button type="submit" size="sm" className="h-10" disabled={pending}>
          Save
        </Button>
      </div>
      {msg && (
        <p className="mt-1 text-xs text-ink-muted" role="status">
          {msg}
        </p>
      )}
    </form>
  );
}
