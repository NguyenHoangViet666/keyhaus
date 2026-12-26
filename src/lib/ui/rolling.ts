/**
 * Which characters of a number change when it goes from one text to another
 * (src/components/motion/rolling-text.tsx). Lined up from the right, like the
 * prices themselves: "990.000₫" to "1.290.000₫" adds "1." on the left.
 */

export type RollingCell = {
  /** What was there; "" when the number got longer. */
  from: string;
  /** What comes; "" when it got shorter. */
  to: string;
};

export type RollingDirection = "up" | "down";

export function rollingCells(from: string, to: string): RollingCell[] {
  const before = Array.from(from);
  const after = Array.from(to);
  const length = Math.max(before.length, after.length);
  return Array.from({ length }, (_, index) => ({
    from: before[index - (length - before.length)] ?? "",
    to: after[index - (length - after.length)] ?? "",
  }));
}

const amountOf = (text: string) => Number(text.replace(/\D/g, ""));

/** Higher numbers come from below, lower ones from above. */
export const rollingDirection = (from: string, to: string): RollingDirection =>
  amountOf(to) >= amountOf(from) ? "up" : "down";
