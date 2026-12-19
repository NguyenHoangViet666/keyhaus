import { Star } from "lucide-react";

import { cn } from "@/lib/cn";

const ratingFormatter = new Intl.NumberFormat("vi-VN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

export type RatingProps = {
  /** Average from 0 to 5 (products.rating_avg). */
  value: number;
  /** Number of reviews; shown as "(12)" when given. */
  count?: number;
  size?: "sm" | "md";
  showValue?: boolean;
  className?: string;
};

/** Read-only stars, partially filled for averages like 4,3. */
export function Rating({
  value,
  count,
  size = "sm",
  showValue = false,
  className,
}: RatingProps) {
  const clamped = Math.min(5, Math.max(0, Number.isFinite(value) ? value : 0));
  const label = `Đánh giá ${ratingFormatter.format(clamped)} trên 5 sao`;
  const star = size === "sm" ? "size-3.5" : "size-4";

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span role="img" aria-label={label} className="relative inline-flex">
        <span className="flex text-rule-strong" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} className={star} strokeWidth={1.5} />
          ))}
        </span>
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 flex overflow-hidden text-ink"
          style={{ width: `${(clamped / 5) * 100}%` }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <Star
              key={i}
              className={cn(star, "shrink-0 fill-current")}
              strokeWidth={1.5}
            />
          ))}
        </span>
      </span>
      {showValue ? (
        <span aria-hidden className="font-mono text-xs text-ink tabular">
          {ratingFormatter.format(clamped)}
        </span>
      ) : null}
      {count !== undefined ? (
        <span className="font-mono text-xs text-ink-2 tabular">
          ({count}
          <span className="sr-only"> đánh giá</span>)
        </span>
      ) : null}
    </span>
  );
}
