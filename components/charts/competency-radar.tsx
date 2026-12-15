"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { ChartFrame, MiniTable, SERIES, TooltipBox } from "./chart-frame";

export function CompetencyRadar({
  data,
  title = "Rubric by competency",
}: {
  data: { name: string; score: number; level: string }[];
  title?: string;
}) {
  return (
    <ChartFrame
      title={title}
      height={300}
      table={
        <MiniTable
          head={["Competency", "Score", "Level"]}
          rows={data.map((d) => [d.name, d.score, d.level])}
        />
      }
    >
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="#e3e3e3" />
          <PolarAngleAxis dataKey="name" tick={{ fontSize: 11, fill: "#5c5c5c" }} />
          <PolarRadiusAxis
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: "#9a9a9a" }}
            tickCount={5}
            axisLine={false}
          />
          <Radar
            dataKey="score"
            stroke={SERIES[0]}
            strokeWidth={2}
            fill={SERIES[0]}
            fillOpacity={0.18}
            dot={{ r: 4, fill: SERIES[0], stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          <Tooltip
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <TooltipBox>
                  <p className="font-semibold">{(payload[0].payload as { name: string }).name}</p>
                  <p>
                    {String(payload[0].value)} · {(payload[0].payload as { level: string }).level}
                  </p>
                </TooltipBox>
              ) : null
            }
          />
        </RadarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}
