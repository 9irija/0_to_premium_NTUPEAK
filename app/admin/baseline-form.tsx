"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateBaselineAction } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

export function BaselineForm({
  batchId,
  name,
  value,
}: {
  batchId: string;
  name: string;
  value: number | null;
}) {
  const [v, setV] = useState(String(value ?? ""));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateBaselineAction(batchId, Number(v));
          setMsg(r.ok ? "Saved" : r.error);
          router.refresh();
        });
      }}
    >
      <label htmlFor={`bl-${batchId}`} className="w-56 text-sm">
        {name}
      </label>
      <Input
        id={`bl-${batchId}`}
        type="number"
        step="0.5"
        min={1}
        value={v}
        onChange={(e) => setV(e.target.value)}
        className="w-24"
      />
      <span className="text-sm text-ink-muted">working days</span>
      <Button size="sm" variant="secondary" disabled={pending}>
        Save
      </Button>
      {msg && (
        <span role="status" className="text-xs text-ink-muted">
          {msg}
        </span>
      )}
    </form>
  );
}
