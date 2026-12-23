import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";

type Shape = "list" | "dashboard" | "detail" | "form";

const times = (count: number) => Array.from({ length: count }, (_, i) => i);

/**
 * Shown while a page checks who is asking and reads its data. It says nothing
 * about the page: whoever may not see it gets these blocks before the 404.
 */
export function AdminSkeleton({ shape = "list" }: { shape?: Shape }) {
  const Body = BODIES[shape];
  return (
    <div aria-busy="true" className="flex w-full min-w-0 flex-col gap-6">
      <span className="sr-only">Đang tải trang</span>
      <div className="flex flex-col gap-3 border-b border-ink pb-5">
        <Skeleton className="h-6 w-40 pointer-coarse:h-10" />
        <Skeleton className="h-8 w-64 max-w-full" />
      </div>
      <Body />
    </div>
  );
}

const BODIES = {
  list: List,
  dashboard: Dashboard,
  detail: Detail,
  form: Form,
} satisfies Record<Shape, () => ReactNode>;

/** Filter bar and a table. */
function List() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:flex">
        <FieldBlock className="col-span-2 lg:w-72" />
        <FieldBlock className="lg:w-48" />
        <FieldBlock className="lg:w-48" />
      </div>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-24" />
        <Rows rows={12} />
      </div>
    </>
  );
}

/** Two bands of numbers, the chart, two tables. */
function Dashboard() {
  return (
    <>
      <div className="grid grid-cols-1 border-t border-l border-rule sm:grid-cols-3">
        {times(3).map((cell) => (
          <Stat key={cell} className="h-26" />
        ))}
      </div>
      <div className="grid grid-cols-2 border-t border-l border-rule lg:grid-cols-4">
        {times(4).map((cell) => (
          <Stat key={cell} className="h-22" />
        ))}
      </div>
      <Box>
        <Skeleton className="h-80" />
      </Box>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {times(2).map((panel) => (
          <Box key={panel}>
            <Rows rows={8} />
          </Box>
        ))}
      </div>
    </>
  );
}

/** What to do next, then two columns of facts. */
function Detail() {
  return (
    <>
      <Box>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-32 pointer-coarse:h-11" />
          <Skeleton className="h-10 w-24 pointer-coarse:h-11" />
        </div>
      </Box>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Box>
          <Rows rows={3} />
        </Box>
        <Box>
          <div className="flex flex-col gap-3">
            {["w-40", "w-32", "w-48", "w-36", "w-44"].map((width) => (
              <Skeleton key={width} className={`h-4 max-w-full ${width}`} />
            ))}
          </div>
        </Box>
      </div>
    </>
  );
}

function Form() {
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <FieldBlock />
      <FieldBlock />
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldBlock />
        <FieldBlock />
      </div>
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-10 w-32 pointer-coarse:h-11" />
    </div>
  );
}

function FieldBlock({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <Skeleton className="h-5 w-20" />
      <Skeleton className="h-10 pointer-coarse:h-11" />
    </div>
  );
}

function Stat({ className }: { className: string }) {
  return (
    <div
      className={`flex flex-col justify-center gap-2 border-r border-b border-rule p-4 ${className}`}
    >
      <Skeleton className="h-6 w-28 max-w-full" />
      <Skeleton className="h-4 w-20 max-w-full" />
    </div>
  );
}

function Box({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col border border-rule">
      <div className="flex min-h-11 items-center border-b border-rule px-4">
        <Skeleton className="h-4 w-36" />
      </div>
      <div className="min-w-0 p-4">{children}</div>
    </div>
  );
}

/** A table: head, then rows of two lines, as in the lists. */
function Rows({ rows }: { rows: number }) {
  return (
    <div className="border border-rule">
      <div className="flex h-10 items-center gap-6 border-b border-ink px-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
      {times(rows).map((row) => (
        <div
          key={row}
          className="flex h-14 items-center gap-6 border-b border-rule px-3 last:border-b-0"
        >
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-36 max-w-full" />
            <Skeleton className="h-3 w-24 max-w-full" />
          </div>
          <Skeleton className="h-4 w-20 max-sm:hidden" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}
