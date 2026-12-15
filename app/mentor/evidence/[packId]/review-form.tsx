"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reviewPackAction } from "@/lib/actions/evidence";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

export function PackReviewForm({ packId }: { packId: string }) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (d: "APPROVED" | "CHANGES_REQUESTED") =>
    start(async () => {
      const r = await reviewPackAction(packId, d, comment);
      if (!r.ok) setError(r.error);
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="review-comment" className="text-sm font-medium">
        Comment for the fresher
      </label>
      <Textarea
        id="review-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        className="min-h-20"
      />
      <Button disabled={pending} onClick={() => go("APPROVED")}>
        Approve
      </Button>
      <Button variant="secondary" disabled={pending} onClick={() => go("CHANGES_REQUESTED")}>
        Request changes
      </Button>
      {error && <Alert tone="bad">{error}</Alert>}
    </div>
  );
}
