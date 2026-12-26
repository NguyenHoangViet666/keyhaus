"use client";

import { useSyncExternalStore } from "react";

import { RollingText } from "@/components/motion/rolling-text";
import { cn } from "@/lib/cn";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { timeLeft } from "@/lib/ui/countdown";

function subscribe(onTick: () => void): () => void {
  const timer = window.setInterval(onTick, 1000);
  return () => window.clearInterval(timer);
}

const currentSecond = () => Math.floor(Date.now() / 1000);

/**
 * Ticking "02:14:33". The server cannot know the visitor's second, so the
 * HTML holds dashes of the same width. Screen readers get the end time
 * instead of a number that changes every second.
 */
export function Countdown({
  to,
  label,
  className,
}: {
  /** Epoch milliseconds. */
  to: number;
  /** "Kết thúc" or "Bắt đầu". */
  label: string;
  className?: string;
}) {
  const second = useSyncExternalStore(subscribe, currentSecond, () => null);
  const left = second === null ? null : timeLeft(to - second * 1000);
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-2 text-sm whitespace-nowrap",
        className,
      )}
    >
      <span className="text-ink-2">
        {label}
        <span aria-hidden> sau</span>
        <span className="sr-only"> lúc {formatDateTimeVN(new Date(to))}</span>
      </span>
      <span aria-hidden className="font-mono font-semibold tabular">
        {left && left.days > 0 ? `${left.days} ngày ` : null}
        <RollingText duration={260}>
          {left ? left.clock : "--:--:--"}
        </RollingText>
      </span>
    </span>
  );
}
