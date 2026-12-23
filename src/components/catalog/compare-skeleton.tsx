import { Skeleton } from "@/components/ui/skeleton";

const COLUMNS = ["a", "b", "c"] as const;
const ROWS = ["w-20", "w-24", "w-16", "w-28", "w-20", "w-24", "w-16", "w-20"];

/** Shaped like the table of `/compare` with three products in it. */
export function CompareSkeleton() {
  return (
    <div aria-busy="true" className="overflow-hidden border border-rule">
      <span className="sr-only">Đang tải bảng so sánh</span>
      <div className="grid min-w-[44rem] grid-cols-[7rem_repeat(3,minmax(0,1fr))] sm:grid-cols-[11rem_repeat(3,minmax(0,1fr))]">
        <div className="border-b border-ink" />
        {COLUMNS.map((column) => (
          <div
            key={column}
            className="border-b border-l border-b-ink border-l-rule"
          >
            <Skeleton className="aspect-[4/3]" />
            <div className="flex flex-col gap-2 border-t border-rule p-3 sm:p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-4/5" />
            </div>
          </div>
        ))}
      </div>
      {ROWS.map((width, row) => (
        <div
          key={row}
          className="grid min-w-[44rem] grid-cols-[7rem_repeat(3,minmax(0,1fr))] border-b border-rule last:border-b-0 sm:grid-cols-[11rem_repeat(3,minmax(0,1fr))]"
        >
          <div className="px-3 py-3.5">
            <Skeleton className={`h-4 ${width}`} />
          </div>
          {COLUMNS.map((column) => (
            <div
              key={column}
              className="border-l border-rule px-3 py-3.5 sm:px-4"
            >
              <Skeleton className={`h-4 ${width}`} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
