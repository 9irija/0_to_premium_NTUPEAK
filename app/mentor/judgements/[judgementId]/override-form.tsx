"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmJudgementAction, overrideAction } from "@/lib/actions/mentor";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

export function OverrideForm({
  judgementId,
  competencies,
  overall,
}: {
  judgementId: string;
  competencies: { id: string; name: string; score: number }[];
  overall: number;
}) {
  const [target, setTarget] = useState<string>(competencies[0]?.id ?? "__overall");
  const current = target === "__overall" ? overall : (competencies.find((c) => c.id === target)?.score ?? 0);
  const [score, setScore] = useState<string>(String(current));
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Score to change" htmlFor="ov-target">
          <Select
            id="ov-target"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              const s =
                e.target.value === "__overall"
                  ? overall
                  : (competencies.find((c) => c.id === e.target.value)?.score ?? 0);
              setScore(String(s));
            }}
          >
            {competencies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (now {c.score})
              </option>
            ))}
            <option value="__overall">Overall (now {overall})</option>
          </Select>
        </Field>
        <Field label="New score (0–100)" htmlFor="ov-score">
          <Input
            id="ov-score"
            type="number"
            min={0}
            max={100}
            step={1}
            value={score}
            onChange={(e) => setScore(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Comment (required, at least 10 characters)" htmlFor="ov-comment">
        <Textarea
          id="ov-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          className="min-h-16"
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending || comment.trim().length < 10}
          onClick={() =>
            start(async () => {
              const r = await overrideAction(
                judgementId,
                target === "__overall" ? null : target,
                Number(score),
                comment,
              );
              setMsg(
                r.ok
                  ? {
                      tone: "good",
                      text: `Saved. Overall ${r.data.overall}, grade ${r.data.grade}, ${r.data.passed ? "passed" : "not passed"}.`,
                    }
                  : { tone: "bad", text: r.error },
              );
              if (r.ok) setComment("");
              router.refresh();
            })
          }
        >
          Override score
        </Button>
        <Button
          variant="secondary"
          disabled={pending || comment.trim().length < 5}
          onClick={() =>
            start(async () => {
              const r = await confirmJudgementAction(judgementId, comment);
              setMsg(
                r.ok ? { tone: "good", text: "Judgement confirmed as-is." } : { tone: "bad", text: r.error },
              );
              router.refresh();
            })
          }
        >
          Confirm judge scores
        </Button>
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
    </div>
  );
}
