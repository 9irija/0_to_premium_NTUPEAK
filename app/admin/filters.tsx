"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/form";

export function Filters({
  batches,
  metrics,
}: {
  batches: { id: string; name: string }[];
  metrics?: Record<string, string>;
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    router.push(`${path}?${p.toString()}`);
  };
  return (
    <div className="flex flex-wrap items-end gap-3" role="group" aria-label="Filters">
      <div className="flex flex-col gap-1">
        <label htmlFor="f-batch" className="text-xs font-medium text-ink-muted">
          Batch
        </label>
        <Select
          id="f-batch"
          value={params.get("batch") ?? ""}
          onChange={(e) => set("batch", e.target.value)}
          className="w-56"
        >
          <option value="">All programme batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </div>
      {metrics && (
        <div className="flex flex-col gap-1">
          <label htmlFor="f-metric" className="text-xs font-medium text-ink-muted">
            Real-client outcome (validation chart)
          </label>
          <Select
            id="f-metric"
            value={params.get("metric") ?? "composite"}
            onChange={(e) => set("metric", e.target.value)}
            className="w-72"
          >
            {Object.entries(metrics).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
      )}
    </div>
  );
}
