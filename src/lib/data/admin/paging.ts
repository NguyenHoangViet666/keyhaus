import "server-only";

import { clampPage } from "@/lib/ui/pagination";

export const ADMIN_PAGE_SIZE = 20;

export type PageOf<T> = {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
};

/** One page of a list; a page past the end shows the last one. */
export async function pageOf<T>(
  wanted: number,
  count: () => Promise<number>,
  rows: (range: { limit: number; offset: number }) => Promise<T[]>,
  size = ADMIN_PAGE_SIZE,
): Promise<PageOf<T>> {
  const total = await count();
  const totalPages = Math.max(1, Math.ceil(total / size));
  const page = clampPage(wanted, totalPages);
  const items =
    total === 0 ? [] : await rows({ limit: size, offset: (page - 1) * size });
  return { items, total, page, totalPages };
}

/** `LIKE` pattern for "contains"; `%` and `_` typed by a person stay text. */
export const containing = (text: string): string =>
  `%${text.replace(/[\\%_]/g, "\\$&")}%`;
