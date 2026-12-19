/**
 * Pagination helpers shared by storefront and admin lists (PLAN 8: the page
 * lives on the URL). Pure functions, no React.
 */

export type PageItem = number | "ellipsis-start" | "ellipsis-end";

export type SearchParamsRecord = Record<
  string,
  string | ReadonlyArray<string> | undefined
>;

const range = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

/**
 * Page numbers to show around `current`, with ellipses for gaps of two or more
 * pages. The list keeps the same length while moving, so buttons do not jump:
 * 10 pages, page 5 -> [1, "ellipsis-start", 4, 5, 6, "ellipsis-end", 10].
 */
export function paginationRange(
  current: number,
  totalPages: number,
  siblings = 1,
): PageItem[] {
  const total = Number.isFinite(totalPages) ? Math.floor(totalPages) : 0;
  if (total <= 0) return [];
  const page = clampPage(current, total);
  const width = Math.max(0, Math.floor(siblings));

  // first + last + current + siblings on both sides + two ellipses
  const slots = width * 2 + 5;
  if (total <= slots) return range(1, total);

  const left = Math.max(page - width, 1);
  const right = Math.min(page + width, total);
  const gapLeft = left > 3;
  const gapRight = right < total - 2;
  const edgeCount = width * 2 + 3;

  if (!gapLeft) return [...range(1, edgeCount), "ellipsis-end", total];
  if (!gapRight) {
    return [1, "ellipsis-start", ...range(total - edgeCount + 1, total)];
  }
  return [1, "ellipsis-start", ...range(left, right), "ellipsis-end", total];
}

/** Any input (NaN, 0, 99) becomes a page between 1 and `totalPages`. */
export function clampPage(page: number, totalPages: number): number {
  const last = Math.max(1, Math.floor(totalPages) || 1);
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(Math.floor(page), 1), last);
}

/** `?page=` from the URL: missing, junk or < 1 means page 1. */
export function parsePageParam(
  value: string | ReadonlyArray<string> | undefined,
): number {
  const raw = typeof value === "string" ? value : value?.[0];
  if (!raw || !/^\d{1,6}$/.test(raw)) return 1;
  return Math.max(1, Number.parseInt(raw, 10));
}

/**
 * Link to `page` that keeps every other filter on the URL. Page 1 drops the
 * parameter so the first page has one canonical URL.
 */
export function pageHref(
  pathname: string,
  searchParams: SearchParamsRecord | URLSearchParams,
  page: number,
  param = "page",
): string {
  const query = new URLSearchParams();
  const entries =
    searchParams instanceof URLSearchParams
      ? Array.from(searchParams.entries())
      : Object.entries(searchParams).flatMap(([key, value]) =>
          value === undefined
            ? []
            : (typeof value === "string" ? [value] : value).map(
                (item) => [key, item] as [string, string],
              ),
        );
  for (const [key, value] of entries) {
    if (key !== param) query.append(key, value);
  }
  if (page > 1) query.set(param, String(Math.floor(page)));
  const qs = query.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
