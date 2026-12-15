import * as React from "react";

/** Chart wrapper: accessible name, fixed height, and a table view so data is never colour/visual-only. */
export function ChartFrame({
  title,
  height = 280,
  table,
  children,
}: {
  title: string;
  height?: number;
  table: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <figure aria-label={title} className="w-full">
      <div style={{ height }} className="w-full">
        {children}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-ink-muted hover:text-ink">View as table</summary>
        <div className="mt-2 overflow-x-auto">{table}</div>
      </details>
    </figure>
  );
}

export const AXIS = { stroke: "#9a9a9a", fontSize: 12, tickLine: false } as const;
export const GRID = "#ececec";
export const SERIES = ["#257de0", "#f47230", "#00b894"] as const;
/** Ordinal blue ramp (steps 250 → 650), lightest still clears 2:1 on white. */
export const ORDINAL = ["#84b9f3", "#519ced", "#338ced", "#2370cd", "#1b64be", "#0f4a96"] as const;

export function MiniTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} className="border-b border-line px-2 py-1 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j} className="border-b border-line/60 px-2 py-1 tabular-nums">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TooltipBox({ children }: { children: React.ReactNode }) {
  return <div className="rounded-md border border-line bg-white px-3 py-2 text-xs shadow-md">{children}</div>;
}
