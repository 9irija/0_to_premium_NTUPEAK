"use client";

import { useTransition } from "react";
import { startVivaAction } from "@/lib/actions/viva";
import { Button } from "@/components/ui/button";

export function StartVivaButton() {
  const [pending, start] = useTransition();
  return (
    <Button disabled={pending} onClick={() => start(() => startVivaAction())}>
      {pending ? "Preparing your first question…" : "Start the viva"}
    </Button>
  );
}
