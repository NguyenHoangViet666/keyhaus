import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

export type BadgeTone =
  "neutral" | "solid" | "signal" | "ok" | "warn" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "border-rule-strong text-ink-2",
  solid: "border-ink bg-ink text-paper",
  // Flash sale, "Mới": the single accent colour, filled.
  signal: "border-signal bg-signal text-signal-ink",
  ok: "border-ok text-ok-text",
  warn: "border-warn text-warn-text",
  danger: "border-danger text-danger-text",
};

/** Small mono label: order status, stock, "Flash sale", "-20%". */
export function Badge({
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-xs border px-2 eyebrow whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
