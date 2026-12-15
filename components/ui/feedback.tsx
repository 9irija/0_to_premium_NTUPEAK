import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  info: { box: "bg-brand-50 text-brand-700 border-brand-100", Icon: Info },
  good: { box: "bg-good-bg text-good border-good/20", Icon: CheckCircle2 },
  warn: { box: "bg-warn-bg text-warn border-warn/20", Icon: AlertTriangle },
  bad: { box: "bg-bad-bg text-bad border-bad/20", Icon: XCircle },
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof styles;
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const { box, Icon } = styles[tone];
  return (
    <div
      role={tone === "bad" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border p-3 text-sm", box, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="flex flex-col gap-0.5">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-ink/80">{children}</div>}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line p-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="max-w-md text-sm text-ink-muted">{children}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-line/70", className)} />;
}

/** Pass/fail with icon + label (status colour is never used alone). */
export function StatusPill({
  ok,
  okLabel = "Met",
  noLabel = "Not yet",
}: {
  ok: boolean;
  okLabel?: string;
  noLabel?: string;
}) {
  return ok ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-good-bg px-2 py-0.5 text-xs font-medium text-good">
      <CheckCircle2 className="size-3.5" aria-hidden /> {okLabel}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-ink-muted border border-line">
      <XCircle className="size-3.5" aria-hidden /> {noLabel}
    </span>
  );
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border border-line bg-surface p-4", className)}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-muted">{sub}</p>}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function GradeBadge({ grade }: { grade: string }) {
  const tone = grade.startsWith("A")
    ? "bg-good-bg text-good"
    : grade === "B"
      ? "bg-brand-50 text-brand-700"
      : grade === "C"
        ? "bg-warn-bg text-warn"
        : "bg-bad-bg text-bad";
  return (
    <span
      className={cn("inline-flex min-w-9 justify-center rounded-md px-2 py-0.5 text-sm font-bold", tone)}
      aria-label={`Grade ${grade}`}
    >
      {grade}
    </span>
  );
}

export function LevelBadge({ level }: { level: string }) {
  const tone =
    level === "Exemplary"
      ? "bg-good-bg text-good"
      : level === "Proficient"
        ? "bg-brand-50 text-brand-700"
        : level === "Developing"
          ? "bg-warn-bg text-warn"
          : "bg-bad-bg text-bad";
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", tone)}>{level}</span>
  );
}
