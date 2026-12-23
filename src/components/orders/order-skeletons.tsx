import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

const times = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Rows of `OrderList`. */
export function OrderListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="border-t border-ink">
      {times(rows).map((row) => (
        <div key={row} className="flex gap-4 border-b border-rule py-4">
          <Skeleton className="size-16 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:justify-between sm:gap-6">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-52 max-w-full" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
            <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-start">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Rows of `OrderItems`. */
export function OrderItemsSkeleton({ rows }: { rows: number }) {
  return (
    <div className="border-t border-ink">
      {times(rows).map((row) => (
        <div key={row} className="flex gap-4 border-b border-rule py-4">
          <Skeleton className="size-16 shrink-0 sm:size-20" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:justify-between sm:gap-6">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-56 max-w-full" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="flex justify-between gap-4 sm:flex-col sm:items-end sm:justify-start sm:gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The sums under an order, a cart or a checkout: label left, amount right. */
export function AmountsSkeleton({
  rows = 3,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {times(rows).map((row) => (
        <div key={row} className="flex justify-between gap-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
      <div className="flex items-center justify-between gap-4 border-t border-ink pt-3">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-7 w-36" />
      </div>
    </div>
  );
}
