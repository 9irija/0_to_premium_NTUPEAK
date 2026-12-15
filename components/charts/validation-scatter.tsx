"use client";

import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS, ChartFrame, GRID, MiniTable, SERIES, TooltipBox } from "./chart-frame";

export function ValidationScatter({
  points,
  yLabel,
}: {
  points: { id: string; name: string; x: number; y: number }[];
  yLabel: string;
}) {
  return (
    <ChartFrame
      title={`Stage B simulator score vs ${yLabel}`}
      height={320}
      table={
        <MiniTable head={["Fresher", "Stage B score", yLabel]} rows={points.map((p) => [p.name, p.x, p.y])} />
      }
    >
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 10, right: 20, bottom: 30, left: 10 }}>
          <CartesianGrid stroke={GRID} />
          <XAxis
            type="number"
            dataKey="x"
            name="Stage B score"
            domain={["dataMin - 3", "dataMax + 3"]}
            {...AXIS}
            label={{
              value: "Stage B simulator score (mean of B1–B3)",
              position: "insideBottom",
              offset: -18,
              fontSize: 12,
              fill: "#5c5c5c",
            }}
            tickFormatter={(v: number) => v.toFixed(0)}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={yLabel}
            domain={["auto", "auto"]}
            {...AXIS}
            label={{
              value: yLabel,
              angle: -90,
              position: "insideLeft",
              fontSize: 12,
              fill: "#5c5c5c",
              style: { textAnchor: "middle" },
            }}
            tickFormatter={(v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))}
          />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const p = active
                ? (payload?.[0]?.payload as { name: string; x: number; y: number } | undefined)
                : undefined;
              return p ? (
                <TooltipBox>
                  <p className="font-semibold">{p.name}</p>
                  <p>Stage B: {p.x}</p>
                  <p>
                    {yLabel}: {p.y}
                  </p>
                </TooltipBox>
              ) : null;
            }}
          />
          <Scatter
            data={points}
            fill={SERIES[0]}
            stroke="#fff"
            strokeWidth={2}
            isAnimationActive={false}
            shape="circle"
          />
        </ScatterChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}
