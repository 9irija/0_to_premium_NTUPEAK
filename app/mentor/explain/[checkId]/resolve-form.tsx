"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resolveExplainAction } from "@/lib/actions/evidence";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

export function ResolveExplainForm({ checkId }: { checkId: string }) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (pass: boolean) =>
    start(async () => {
      const r = await resolveExplainAction(checkId, pass, comment);
      if (!r.ok) setError(r.error);
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="resolve-comment" className="text-sm font-medium">
        Outcome of your conversation
      </label>
      <Textarea
        id="resolve-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        className="min-h-16"
      />
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => go(true)}>
          Mark as passed
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => go(false)}>
          Keep flagged
        </Button>
      </div>
      {error && <Alert tone="bad">{error}</Alert>}
    </div>
  );
}
