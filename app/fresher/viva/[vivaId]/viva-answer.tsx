"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { answerVivaAction } from "@/lib/actions/viva";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { DictationButton, SpeakTextButton } from "@/components/ui/dictation";

export function VivaAnswer({
  vivaId,
  topic,
  question,
  isFollowUp,
}: {
  vivaId: string;
  topic: string;
  question: string;
  isFollowUp: boolean;
}) {
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Card className="border-brand-100">
      <CardHeader className="pb-2">
        <CardDescription>
          {topic}
          {isFollowUp ? " · adaptive follow-up" : ""}
        </CardDescription>
        <CardTitle className="leading-snug" data-testid="viva-question">
          {question}
        </CardTitle>
        <SpeakTextButton text={question} label="Read the question aloud" />
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <label htmlFor="viva-answer" className="sr-only">
          Your answer
        </label>
        <Textarea
          id="viva-answer"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          className="min-h-32"
          placeholder="Explain in your own words, with an example if you can. You can also speak your answer."
          data-testid="viva-answer"
        />
        <DictationButton
          value={answer}
          onChange={setAnswer}
          disabled={pending}
          showPrivacyNote
          testId="viva-dictate"
        />
        {error && <Alert tone="bad">{error}</Alert>}
        <Button
          className="self-start"
          disabled={pending || !answer.trim()}
          data-testid="viva-submit"
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await answerVivaAction(vivaId, answer);
              if (!r.ok) setError(r.error);
              else setAnswer("");
              router.refresh();
            })
          }
        >
          {pending ? "The examiner is reading…" : "Submit answer"}
        </Button>
      </CardContent>
    </Card>
  );
}
