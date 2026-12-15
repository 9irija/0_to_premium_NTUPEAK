import { STAGE_LABELS, STAGES, type StageId } from "@/lib/domain/config";
import type { Criterion } from "@/lib/domain/gates";
import { StatusPill } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

export function ChecklistView({ criteria }: { criteria: Criterion[] }) {
  return (
    <ul className="divide-y divide-line">
      {criteria.map((c) => (
        <li key={c.id} className="flex items-start justify-between gap-3 py-2.5">
          <div>
            <p className="text-sm font-medium">{c.label}</p>
            <p className="text-xs text-ink-muted">{c.detail}</p>
          </div>
          <StatusPill ok={c.met} />
        </li>
      ))}
    </ul>
  );
}

export function StageTrack({ stage }: { stage: StageId }) {
  const idx = STAGES.indexOf(stage);
  return (
    <ol className="flex flex-wrap gap-1.5" aria-label="Programme stages">
      {STAGES.map((s, i) => (
        <li
          key={s}
          aria-current={i === idx ? "step" : undefined}
          className={cn(
            "rounded-full border px-2.5 py-1 text-xs font-medium",
            i < idx && "border-good/30 bg-good-bg text-good",
            i === idx && "border-brand-500 bg-brand-500 text-white",
            i > idx && "border-line bg-white text-ink-muted",
          )}
        >
          {i < idx ? "✓ " : ""}
          {STAGE_LABELS[s].replace("Stage ", "")}
        </li>
      ))}
    </ol>
  );
}
