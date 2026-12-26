import { MovingList } from "@/components/motion/moving-list";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import type { ProductCardDTO } from "@/lib/data/catalog-types";

import { ProductCard } from "./product-card";

/** Cells touch and share 1px rules (PLAN 10.2). */
const gridClass = "grid grid-cols-2 border-t border-l border-rule";
const cellClass = "min-w-0 border-r border-b border-rule";

const columns = {
  /** Full page width. */
  4: "sm:grid-cols-3 lg:grid-cols-4",
  /** Next to the filter panel. */
  3: "sm:grid-cols-3 lg:grid-cols-3",
} as const;

export type GridColumns = keyof typeof columns;

export function ProductGrid({
  products,
  asOf,
  label,
  query,
  compare,
  eagerCount = 0,
  columnCount = 4,
  headingLevel,
  className,
}: {
  products: ReadonlyArray<ProductCardDTO>;
  asOf: number;
  /** Name of the list for screen readers. */
  label?: string;
  query?: string;
  compare?: boolean;
  /** How many photos load right away. */
  eagerCount?: number;
  columnCount?: GridColumns;
  headingLevel?: "h2" | "h3";
  className?: string;
}) {
  return (
    <MovingList
      aria-label={label}
      className={cn(gridClass, columns[columnCount], className)}
    >
      {products.map((product, index) => (
        <li key={product.id} data-cell={product.id} className={cellClass}>
          <ProductCard
            product={product}
            asOf={asOf}
            query={query}
            compare={compare}
            eager={index < eagerCount}
            headingLevel={headingLevel}
          />
        </li>
      ))}
    </MovingList>
  );
}

/** Same footprint as a grid of cards, while the list loads. */
export function ProductGridSkeleton({
  count = 8,
  columnCount = 4,
}: {
  count?: number;
  columnCount?: GridColumns;
}) {
  return (
    <div className={cn(gridClass, columns[columnCount])}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={cellClass}>
          <Skeleton className="aspect-[4/3]" />
          <div className="flex flex-col gap-2 p-3 sm:p-4">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="mt-1.5 h-5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
