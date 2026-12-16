"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AXIS, ChartFrame, GRID, MiniTable, ORDINAL, SERIES, TooltipBox } from "./chart-frame";

type Row = Record<string, string | number | null | boolean>;

/** TFAD per batch: time-based (historical baseline) vs evidence-based programme batches, with the baseline line. */
export function TfadBatchBars({
  rows,
  baseline,
}: {
  rows: { batch: string; avgTfad: number | null; isHistorical: boolean; n: number }[];
  baseline: number | null;
}) {
  const data = rows.map((r) => ({ ...r, value: r.avgTfad ?? 0 }));
  return (
    <ChartFrame
      title="Working days to first accepted client work, per batch"
      table={
        <MiniTable
          head={["Batch", "Type", "Avg working days", "Freshers with accepted work"]}
          rows={rows.map((r) => [
            r.batch,
            r.isHistorical ? "Time-based baseline" : "0 to Premium",
            r.avgTfad ?? "–",
            r.isHistorical ? "–" : r.n,
          ])}
        />
      }
    >
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 20, right: 16, bottom: 8, left: 0 }} barCategoryGap="30%">
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="batch" {...AXIS} interval={0} tick={{ fontSize: 11 }} />
          <YAxis {...AXIS} />
          <Tooltip
            cursor={{ fill: "#f2f4f7" }}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
              return p ? (
                <TooltipBox>
                  <p className="font-semibold">{p.batch}</p>
                  <p>
                    {p.isHistorical ? "Baseline (time-based)" : `Average, n=${p.n}`}: {p.avgTfad ?? "–"} days
                  </p>
                </TooltipBox>
              ) : null;
            }}
          />
          {baseline !== null && (
            <ReferenceLine
              y={baseline}
              stroke="#5c5c5c"
              strokeDasharray="4 4"
              label={{
                value: `Baseline ${baseline}`,
                position: "insideTopRight",
                fontSize: 11,
                fill: "#5c5c5c",
              }}
            />
          )}
          <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={56}>
            {data.map((d) => (
              <Cell key={d.batch} fill={d.isHistorical ? SERIES[1] : SERIES[0]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="mt-1 flex gap-4 text-xs text-ink-muted" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: SERIES[1] }} /> Time-based batches
          (baseline)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: SERIES[0] }} /> 0 to Premium batches
        </span>
      </div>
    </ChartFrame>
  );
}

/** One measure per category, single series. */
export function SimpleBars({
  data,
  dataKey,
  nameKey,
  title,
  unit,
  baseline,
  ordinal,
  height = 260,
  horizontal,
}: {
  data: Row[];
  dataKey: string;
  nameKey: string;
  title: string;
  unit?: string;
  baseline?: number | null;
  ordinal?: boolean;
  height?: number;
  horizontal?: boolean;
}) {
  return (
    <ChartFrame
      title={title}
      height={height}
      table={
        <MiniTable
          head={[nameKey, `${dataKey}${unit ? ` (${unit})` : ""}`]}
          rows={data.map((d) => [String(d[nameKey]), d[dataKey] === null ? "–" : String(d[dataKey])])}
        />
      }
    >
      <ResponsiveContainer>
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 16, right: 24, bottom: 8, left: horizontal ? 24 : 0 }}
          barCategoryGap="25%"
        >
          <CartesianGrid stroke={GRID} vertical={!!horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" {...AXIS} allowDecimals={false} />
              <YAxis type="category" dataKey={nameKey} {...AXIS} width={110} tick={{ fontSize: 11 }} />
            </>
          ) : (
            <>
              <XAxis dataKey={nameKey} {...AXIS} interval={0} tick={{ fontSize: 11 }} />
              <YAxis {...AXIS} />
            </>
          )}
          <Tooltip
            cursor={{ fill: "#f2f4f7" }}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as Row | undefined) : undefined;
              return p ? (
                <TooltipBox>
                  <p className="font-semibold">{String(p[nameKey])}</p>
                  <p>
                    {p[dataKey] === null ? "–" : String(p[dataKey])}
                    {unit ? ` ${unit}` : ""}
                  </p>
                </TooltipBox>
              ) : null;
            }}
          />
          {baseline != null && (
            <ReferenceLine
              {...(horizontal ? { x: baseline } : { y: baseline })}
              stroke="#5c5c5c"
              strokeDasharray="4 4"
              label={{
                value: `Baseline ${baseline}`,
                position: "insideTopRight",
                fontSize: 11,
                fill: "#5c5c5c",
              }}
            />
          )}
          <Bar
            dataKey={dataKey}
            radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
            isAnimationActive={false}
            maxBarSize={48}
          >
            {data.map((d, i) => (
              <Cell key={String(d[nameKey])} fill={ordinal ? ORDINAL[i % ORDINAL.length] : SERIES[0]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/** Grouped bars: one group per category, ≤ 3 series (fixed slot order), with a legend. */
export function GroupedBars({
  data,
  nameKey,
  series,
  title,
  domain,
}: {
  data: Row[];
  nameKey: string;
  series: string[];
  title: string;
  domain?: [number, number];
}) {
  const shown = series.slice(0, 3);
  return (
    <ChartFrame
      title={title}
      height={300}
      table={
        <MiniTable
          head={[nameKey, ...shown]}
          rows={data.map((d) => [
            String(d[nameKey]),
            ...shown.map((s) => (d[s] == null ? "–" : String(d[s]))),
          ])}
        />
      }
    >
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 16, right: 16, bottom: 8, left: 0 }} barGap={2}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={nameKey} {...AXIS} />
          <YAxis {...AXIS} domain={domain ?? [0, "auto"]} />
          <Tooltip
            cursor={{ fill: "#f2f4f7" }}
            content={({ active, payload, label }) =>
              active && payload?.length ? (
                <TooltipBox>
                  <p className="font-semibold">{String(label)}</p>
                  {payload.map((p) => (
                    <p key={String(p.dataKey)}>
                      <span className="mr-1 inline-block size-2 rounded-sm" style={{ background: p.color }} />
                      {String(p.dataKey)}: {String(p.value)}
                    </p>
                  ))}
                </TooltipBox>
              ) : null
            }
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {shown.map((s, i) => (
            <Bar
              key={s}
              dataKey={s}
              fill={SERIES[i]}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
              maxBarSize={28}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}
