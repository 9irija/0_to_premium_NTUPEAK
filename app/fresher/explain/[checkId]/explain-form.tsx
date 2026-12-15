"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { answerExplainAction } from "@/lib/actions/evidence";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/form";
import { Alert, StatusPill } from "@/components/ui/feedback";
import { DictationButton } from "@/components/ui/dictation";

type Q = {
  id: string;
  focus: string;
  question: string;
  answer: string | null;
  verdict: string | null;
  reason: string | null;
};

export function ExplainForm({ checkId, questions }: { checkId: string; questions: Q[] }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-4">
      {questions.map((q, i) => (
        <Card key={q.id}>
          <CardHeader className="pb-2">
            <CardDescription>
              Question {i + 1} · {q.focus}
            </CardDescription>
            <CardTitle className="leading-snug">{q.question}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {q.answer ? (
              <>
                <p className="whitespace-pre-wrap rounded-md bg-canvas p-2 text-sm">{q.answer}</p>
                <div className="flex items-center gap-2 text-sm">
                  <StatusPill
                    ok={q.verdict === "understood"}
                    okLabel="Understood"
                    noLabel={
                      q.verdict === "pasted"
                        ? "Looks pasted"
                        : q.verdict === "shallow"
                          ? "Too shallow"
                          : "Not understood"
                    }
                  />{" "}
                  <span className="text-ink-muted">{q.reason}</span>
                </div>
              </>
            ) : (
              <>
                <label htmlFor={`a-${q.id}`} className="sr-only">
                  Your answer
                </label>
                <Textarea
                  id={`a-${q.id}`}
                  value={drafts[q.id] ?? ""}
                  onChange={(e) => setDrafts({ ...drafts, [q.id]: e.target.value })}
                  placeholder="In your own words: why, what would break, how you confirmed it…"
                  onPaste={() => setError("Tip: pasted text is detected. Write it in your own words.")}
                />
                <DictationButton
                  value={drafts[q.id] ?? ""}
                  onChange={(next) => setDrafts((d) => ({ ...d, [q.id]: next }))}
                  disabled={pending}
                  label="Explain it out loud"
                  showPrivacyNote={i === 0}
                />
                <Button
                  size="sm"
                  className="self-start"
                  disabled={pending || !(drafts[q.id] ?? "").trim()}
                  onClick={() =>
                    start(async () => {
                      setError(null);
                      const r = await answerExplainAction(checkId, q.id, drafts[q.id] ?? "");
                      if (!r.ok) setError(r.error);
                      router.refresh();
                    })
                  }
                >
                  Submit answer
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      ))}
      {error && <Alert tone="info">{error}</Alert>}
    </div>
  );
}
