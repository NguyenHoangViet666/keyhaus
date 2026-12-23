import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProductListDTO } from "@/lib/data/catalog-types";
import {
  activeFilters,
  catalogHref,
  clearFilters,
  PRODUCTS_PER_PAGE,
  toSearchParams,
  type CatalogQuery,
} from "@/lib/domain/catalog-query";

import {
  FilterDrawer,
  FilterPanel,
  Listing,
  ListingResults,
  SortSelect,
} from "./filter-panel";
import { ProductGrid, ProductGridSkeleton } from "./product-grid";

const layout =
  "grid items-start gap-x-10 lg:grid-cols-[15rem_minmax(0,1fr)] xl:gap-x-12";

/** Filters, sort, chips, product grid and pages: /c, /search and /brands. */
export function ListingView({
  pathname,
  query,
  list,
  empty,
}: {
  pathname: string;
  query: CatalogQuery;
  list: ProductListDTO;
  /** Shown when nothing matches and no filter is on. */
  empty: ReactNode;
}) {
  const brandNames = Object.fromEntries(
    list.facets.brands.map((brand) => [brand.value, brand.label]),
  );
  const chips = activeFilters(query, brandNames);
  const first = (list.page - 1) * PRODUCTS_PER_PAGE + 1;
  const last = first + list.items.length - 1;

  if (list.total === 0 && chips.length === 0) return empty;

  return (
    <Listing
      pathname={pathname}
      query={query}
      facets={list.facets}
      total={list.total}
    >
      <div className={layout}>
        <aside
          aria-label="Bộ lọc"
          className="hidden border-t border-ink lg:block"
        >
          <FilterPanel />
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterDrawer />
            <p
              aria-live="polite"
              className="order-last w-full text-sm text-ink-2 sm:order-none sm:w-auto"
            >
              <span className="font-mono font-semibold text-ink tabular">
                {list.total}
              </span>{" "}
              sản phẩm
              {list.totalPages > 1 ? (
                <span className="tabular">
                  , đang xem {first}–{last}
                </span>
              ) : null}
            </p>
            <SortSelect />
          </div>

          {chips.length > 0 ? (
            <ul
              aria-label="Bộ lọc đang chọn"
              className="flex flex-wrap items-center gap-1.5"
            >
              {chips.map((chip) => (
                <li key={chip.key}>
                  <Link
                    href={catalogHref(pathname, chip.without)}
                    scroll={false}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-xs border border-ink px-2.5 text-xs transition-colors duration-150 hover:bg-ink hover:text-paper pointer-coarse:min-h-10"
                  >
                    <span className="sr-only">Bỏ lọc </span>
                    {chip.label}
                    <X aria-hidden className="size-3.5" />
                  </Link>
                </li>
              ))}
              {chips.length > 1 ? (
                <li>
                  <Link
                    href={catalogHref(pathname, clearFilters(query))}
                    scroll={false}
                    className="inline-flex min-h-8 items-center px-2 text-xs underline underline-offset-4 pointer-coarse:min-h-10"
                  >
                    Xóa hết
                  </Link>
                </li>
              ) : null}
            </ul>
          ) : null}

          <ListingResults>
            {list.items.length > 0 ? (
              <ProductGrid
                label="Sản phẩm"
                products={list.items}
                asOf={list.asOf}
                query={query.q}
                compare
                columnCount={3}
                eagerCount={6}
                headingLevel="h2"
              />
            ) : (
              <EmptyState
                title="Không có sản phẩm nào khớp hết các bộ lọc"
                description="Bỏ bớt một điều kiện ở trên, hoặc xem lại toàn bộ danh sách."
                action={
                  <Link
                    href={catalogHref(pathname, clearFilters(query))}
                    className={buttonClasses({ variant: "secondary" })}
                  >
                    Xóa bộ lọc
                  </Link>
                }
              />
            )}
          </ListingResults>

          <Pagination
            pathname={pathname}
            searchParams={toSearchParams(query)}
            page={list.page}
            totalPages={list.totalPages}
            label="Các trang sản phẩm"
            className="mt-4"
          />
        </div>
      </div>
    </Listing>
  );
}

export function ListingSkeleton() {
  return (
    <div aria-busy="true" className={layout}>
      <span className="sr-only">Đang tải sản phẩm</span>
      <div className="hidden flex-col gap-3 border-t border-ink pt-4 lg:flex">
        {Array.from({ length: 12 }, (_, index) => (
          <Skeleton key={index} className="h-5 w-4/5" />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-44" />
        </div>
        <ProductGridSkeleton count={9} columnCount={3} />
      </div>
    </div>
  );
}
