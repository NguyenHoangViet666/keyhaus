"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { formatVnd } from "@/lib/domain/money";
import type { RevenueDay } from "@/lib/domain/revenue";

const HEIGHT = 260;

/** "2026-12-20" -> "20/12" */
const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Axis ticks: 12500000 -> "12,5 tr". */
const millions = (amount: number) =>
  amount === 0
    ? "0"
    : `${(amount / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`;

/**
 * One bar per day in ink; orange marks the day under the pointer. The numbers
 * are also in the table below the chart, which is what screen readers get.
 */
export function RevenueChart({ days }: { days: RevenueDay[] }) {
  const still = useReducedMotion();
  const total = days.reduce((sum, day) => sum + day.revenue, 0);
  const best = days.reduce((a, b) => (b.revenue > a.revenue ? b : a));

  return (
    <div
      role="img"
      aria-label={`Biểu đồ doanh thu ${days.length} ngày: tổng ${formatVnd(total)}, cao nhất ngày ${shortDay(best.day)} với ${formatVnd(best.revenue)}.`}
      className="w-full min-w-0 font-mono text-xs [&_*]:outline-none"
      style={{ height: HEIGHT }}
    >
      <ResponsiveContainer
        width="100%"
        height={HEIGHT}
        initialDimension={{ width: 640, height: HEIGHT }}
      >
        <BarChart
          data={days}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
          barCategoryGap={2}
          accessibilityLayer={false}
        >
          <CartesianGrid vertical={false} stroke="var(--rule)" />
          <XAxis
            dataKey="day"
            tickFormatter={shortDay}
            tick={{ fill: "var(--ink-2)", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "var(--ink)" }}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={millions}
            tick={{ fill: "var(--ink-2)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={52}
            tickCount={4}
          />
          <Tooltip
            cursor={{ fill: "var(--paper-2)" }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const day = payload?.[0]?.payload as RevenueDay | undefined;
              if (!active || !day) return null;
              return (
                <div className="border border-ink bg-paper px-3 py-2 text-ink">
                  <p>{shortDay(day.day)}</p>
                  <p className="text-sm font-semibold">
                    {formatVnd(day.revenue)}
                  </p>
                  <p className="text-ink-2">{day.orders} đơn</p>
                </div>
              );
            }}
          />
          <Bar
            dataKey="revenue"
            fill="var(--ink)"
            activeBar={{ fill: "var(--signal)" }}
            radius={[2, 2, 0, 0]}
            maxBarSize={24}
            isAnimationActive={!still}
            animationDuration={420}
            animationEasing="ease-out"
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
