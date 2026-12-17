"use client";
import { LineCustomSvgLayer, LineSeries, ResponsiveLine } from "@nivo/line";
import { differenceInDays, getISOWeek, min } from "date-fns";
import { useEffect, useRef, useState } from "react";
import Grade, { frenchRounded } from "../../../../grades";
import { getSchemeCategory10Color } from "../../../../utils";

const DashedSolidLine: LineCustomSvgLayer<LineSeries & { trend?: boolean }> = ({
  series,
  lineGenerator,
  xScale,
  yScale,
}) =>
  series.map(({ id, data, color, trend }) => (
    <path
      key={id}
      d={lineGenerator(
        data.map((d) => ({ x: xScale(d.data.x), y: yScale(d.data.y) })),
      )!}
      fill="none"
      stroke={color}
      style={
        trend ? { strokeDasharray: "3, 3", strokeWidth: 1 } : { strokeWidth: 1 }
      }
    />
  ));

// The ticks fall on midnight UTC
// Weeks are numbered like the calendar's, starting on Mondays
const formatWeek = (v: Date) =>
  "W" +
  getISOWeek(
    new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()),
  ).toString();
const formatMonth = (v: Date) =>
  v.getUTCMonth() === 0
    ? String(v.getUTCFullYear())
    : v.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });
const formatYear = (v: Date) => String(v.getUTCFullYear());

const tickIntervals = [
  { tickValues: "every 1 monday", days: 7, format: formatWeek },
  { tickValues: "every 2 mondays", days: 14, format: formatWeek },
  { tickValues: "every 1 month", days: 31, format: formatMonth },
  { tickValues: "every 2 months", days: 61, format: formatMonth },
  { tickValues: "every 3 months", days: 92, format: formatMonth },
  { tickValues: "every 6 months", days: 183, format: formatMonth },
  { tickValues: "every 1 year", days: 366, format: formatYear },
  { tickValues: "every 2 years", days: 731, format: formatYear },
  { tickValues: "every 5 years", days: 1827, format: formatYear },
];
const minTickSpacing = 32; // px, enough for "2025" or "W48" and a gap
const margin = { top: 10, right: 50, bottom: 50, left: 25 };

export default function DiaryExerciseGraph({
  data,
}: {
  data: {
    id: string;
    data: { x: Date; y: number | null }[];
    color: string;
    trend?: boolean;
  }[];
}) {
  const [now] = useState(() => new Date());

  const minY = data.reduce(
    (min, serie) =>
      Math.min(min, ...serie.data.map((d) => d.y).filter(Boolean)),
    Infinity,
  );
  const maxY = data.reduce(
    (max, serie) =>
      Math.max(max, ...serie.data.map((d) => d.y).filter(Boolean)),
    -Infinity,
  );
  const yValues = frenchRounded.data
    .map((v) => v.value)
    .filter((v) => v >= minY && v <= maxY);

  const chartRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!chartRef.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry!.contentRect.width),
    );
    observer.observe(chartRef.current);
    return () => observer.disconnect();
  }, []);

  // As frequent as the chart's width allows, so the labels don't overlap
  const maxTicks = (width - margin.left - margin.right) / minTickSpacing;
  const spanInDays = differenceInDays(
    now,
    min(data.flatMap((serie) => serie.data.map((d) => d.x))),
  );
  const tickInterval =
    tickIntervals.find(({ days }) => spanInDays / days + 1 <= maxTicks) ??
    tickIntervals[tickIntervals.length - 1]!;

  const colors = data.map((d, i) => d.color || getSchemeCategory10Color(i));

  return (
    <div className="w-full">
      {/* Nivo's legend doesn't wrap, so on phones it ran off both sides of the chart */}
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-2 text-[11px]">
        {data.map((d, i) =>
          d.trend ? null : (
            <li key={d.id} className="flex items-center gap-1.5">
              <span
                className="inline-block size-3"
                style={{ backgroundColor: colors[i] }}
              />
              {d.id}
            </li>
          ),
        )}
      </ul>
      <div className="aspect-video w-full" ref={chartRef}>
        {/* Nivo crashes on a time scale without any times */}
        {data.some((serie) => serie.data.length) ? (
          <ResponsiveLine
            data={data}
            margin={margin}
            xScale={{ type: "time", max: now }}
            axisBottom={{
              tickValues: tickInterval.tickValues,
              format: tickInterval.format,
            }}
            yScale={{ type: "linear", min: minY }}
            gridYValues={yValues}
            colors={colors}
            axisLeft={null}
            axisRight={{
              legend: "Grade",
              legendOffset: 40,
              tickSize: 0,
              format: (v) => new Grade(Number(v)).name,
              tickValues: yValues,
            }}
            enableGridY
            animate
            enableArea
            areaBlendMode="normal"
            areaBaselineValue={minY}
            areaOpacity={0.6}
            curve="catmullRom"
            layers={[
              "grid",
              "markers",
              "areas",
              "slices",
              "points",
              "axes",
              DashedSolidLine,
            ]}
            pointSize={4}
          />
        ) : null}
      </div>
    </div>
  );
}
