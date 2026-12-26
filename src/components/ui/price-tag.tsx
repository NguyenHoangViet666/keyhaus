import { discountPercent, formatVnd } from "@/lib/domain/money";
import { RollingText } from "@/components/motion/rolling-text";
import { cn } from "@/lib/cn";

export type PriceTagProps = {
  /** What the customer pays now, whole VND. */
  price: number;
  /** Struck-through reference price: compare_at_price, or the normal price during a flash sale (PLAN 6.1). */
  compareAtPrice?: number | null;
  /** "Từ 1.290.000₫" on product cards with several variants. */
  from?: boolean;
  /** Show the "-20%" badge next to a discounted price. */
  showPercent?: boolean;
  size?: "sm" | "md" | "lg";
  /** Digits roll over when the price changes, e.g. with the variant. */
  rolling?: boolean;
  className?: string;
};

const priceSizes = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-2xl tracking-tight",
} as const;

/** Price in JetBrains Mono; sale price in the signal colour (PLAN 10.2). */
export function PriceTag({
  price,
  compareAtPrice,
  from = false,
  showPercent = true,
  size = "md",
  rolling = false,
  className,
}: PriceTagProps) {
  const percent = discountPercent(price, compareAtPrice);
  const onSale = percent > 0 && compareAtPrice != null;

  return (
    <p
      className={cn(
        "flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono tabular",
        className,
      )}
    >
      {from ? <span className="text-xs text-ink-2">Từ</span> : null}
      <span
        className={cn(
          "font-semibold",
          priceSizes[size],
          onSale ? "text-signal-text" : "text-ink",
        )}
      >
        {onSale ? <span className="sr-only">Giá bán: </span> : null}
        {rolling ? (
          <RollingText>{formatVnd(price)}</RollingText>
        ) : (
          formatVnd(price)
        )}
      </span>
      {onSale ? (
        <>
          <del
            className={cn(
              "text-ink-2",
              size === "lg" ? "text-base" : "text-xs",
            )}
          >
            <span className="sr-only">Giá gốc: </span>
            {formatVnd(compareAtPrice)}
          </del>
          {showPercent ? (
            <span className="self-center rounded-xs bg-signal px-1 text-[11px] leading-4 font-semibold text-signal-ink">
              -{percent}%
            </span>
          ) : null}
        </>
      ) : null}
    </p>
  );
}
