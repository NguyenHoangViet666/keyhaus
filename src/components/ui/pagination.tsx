import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/cn";
import {
  clampPage,
  pageHref,
  paginationRange,
  type SearchParamsRecord,
} from "@/lib/ui/pagination";

export type PaginationProps = {
  /** Path of the list, e.g. "/c/ban-phim" or "/admin/orders". */
  pathname: string;
  /** Current filters; kept on every page link. */
  searchParams?: SearchParamsRecord | URLSearchParams;
  page: number;
  totalPages: number;
  /** Query parameter name, "page" by default. */
  param?: string;
  /** Name of the nav landmark; change it when a page has two paginations. */
  label?: string;
  className?: string;
};

const cell =
  "inline-flex h-10 min-w-10 pointer-coarse:h-11 items-center justify-center gap-1 border-r border-rule px-3 font-mono text-sm tabular last:border-r-0";

/**
 * Server-side pagination as plain links (state on the URL, PLAN 8).
 * Phones get "Trang 2/10" with previous/next; wider screens get numbers.
 */
export function Pagination({
  pathname,
  searchParams = {},
  page,
  totalPages,
  param = "page",
  label = "Phân trang",
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;
  const current = clampPage(page, totalPages);
  const href = (target: number) =>
    pageHref(pathname, searchParams, target, param);
  const items = paginationRange(current, totalPages);

  return (
    <nav aria-label={label} className={cn("flex justify-center", className)}>
      <ul className="flex items-stretch border border-rule">
        <li className="flex border-r border-rule">
          {current > 1 ? (
            <Link
              href={href(current - 1)}
              rel="prev"
              className={cn(cell, "border-r-0 hover:bg-paper-2")}
            >
              <ChevronLeft aria-hidden className="size-4" />
              <span className="sr-only sm:not-sr-only">Trước</span>
              <span className="sr-only">: trang {current - 1}</span>
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className={cn(cell, "border-r-0 text-ink-2 opacity-60")}
            >
              <ChevronLeft aria-hidden className="size-4" />
              <span className="sr-only sm:not-sr-only">Trước</span>
            </span>
          )}
        </li>

        <li className="flex border-r border-rule sm:hidden">
          <span className={cn(cell, "border-r-0")}>
            Trang {current}/{totalPages}
          </span>
        </li>

        {items.map((item) =>
          typeof item === "number" ? (
            <li key={item} className="hidden border-r border-rule sm:flex">
              {item === current ? (
                <span
                  aria-current="page"
                  className={cn(cell, "border-r-0 bg-ink text-paper")}
                >
                  <span className="sr-only">Trang </span>
                  {item}
                </span>
              ) : (
                <Link
                  href={href(item)}
                  className={cn(cell, "border-r-0 hover:bg-paper-2")}
                >
                  <span className="sr-only">Trang </span>
                  {item}
                </Link>
              )}
            </li>
          ) : (
            <li
              key={item}
              aria-hidden
              className="hidden border-r border-rule sm:flex"
            >
              <span className={cn(cell, "border-r-0 text-ink-2")}>…</span>
            </li>
          ),
        )}

        <li className="flex">
          {current < totalPages ? (
            <Link
              href={href(current + 1)}
              rel="next"
              className={cn(cell, "hover:bg-paper-2")}
            >
              <span className="sr-only sm:not-sr-only">Sau</span>
              <span className="sr-only">: trang {current + 1}</span>
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className={cn(cell, "text-ink-2 opacity-60")}
            >
              <span className="sr-only sm:not-sr-only">Sau</span>
              <ChevronRight aria-hidden className="size-4" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
