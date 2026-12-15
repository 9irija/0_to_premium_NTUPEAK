"use client";

import { useTransition } from "react";
import { startSimAction } from "@/lib/actions/simulator";
import { Button } from "@/components/ui/button";

export function StartButton({ scenarioId, slug }: { scenarioId: string; slug: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      disabled={pending}
      onClick={() => start(() => startSimAction(scenarioId))}
      data-testid={`start-${slug}`}
    >
      {pending ? "Starting…" : "Start session"}
    </Button>
  );
}
