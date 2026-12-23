"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { useEarlyChoices } from "@/components/ui/use-early-choices";
import { cn } from "@/lib/cn";
import type { Facets, FacetValue } from "@/lib/data/catalog-types";
import {
  activeFilters,
  catalogHref,
  clearFilters,
  effectiveSort,
  PRICE_PRESETS,
  PRODUCT_SORT_LABELS,
  sortOptions,
  toggleAttribute,
  toggleBrand,
  withFilters,
  type CatalogQuery,
  type ProductSort,
} from "@/lib/domain/catalog-query";
import { PRODUCT_ATTRIBUTE_LABELS } from "@/lib/domain/enums";
import { formatVnd } from "@/lib/domain/money";

type ListingContextValue = {
  pathname: string;
  query: CatalogQuery;
  facets: Facets;
  total: number;
  pending: boolean;
  /** Shows the change at once, then loads the list for the new URL. */
  apply: (next: CatalogQuery) => void;
};

const ListingContext = createContext<ListingContextValue | null>(null);

function useListing(): ListingContextValue {
  const value = useContext(ListingContext);
  if (!value) throw new Error("useListing must be used inside <Listing>");
  return value;
}

/**
 * State of a product list page. The URL is the source of truth (PLAN 8.1);
 * ticking a box pushes a new URL and the boxes show the choice while the
 * server answers.
 */
export function Listing({
  pathname,
  query,
  facets,
  total,
  children,
}: {
  pathname: string;
  query: CatalogQuery;
  facets: Facets;
  total: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(query);

  const apply = (next: CatalogQuery) => {
    startTransition(() => {
      setOptimistic(next);
      router.push(catalogHref(pathname, next), { scroll: false });
    });
  };

  return (
    <ListingContext
      value={{ pathname, query: optimistic, facets, total, pending, apply }}
    >
      {children}
    </ListingContext>
  );
}

/** Dims the products while a new list is on its way. */
export function ListingResults({ children }: { children: ReactNode }) {
  const { pending } = useListing();
  return (
    <div
      aria-busy={pending}
      className={cn("transition-opacity duration-150", pending && "opacity-50")}
    >
      {children}
    </div>
  );
}

export function SortSelect() {
  const { query, apply } = useListing();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="sr-only whitespace-nowrap sm:not-sr-only">
        Sắp xếp
      </Label>
      <Select
        id={id}
        name="sort"
        value={effectiveSort(query)}
        options={sortOptions(query.q !== "").map((sort) => ({
          value: sort,
          label: PRODUCT_SORT_LABELS[sort],
        }))}
        onChange={(event) =>
          apply(withFilters(query, { sort: event.target.value as ProductSort }))
        }
        className="w-40 sm:w-44"
      />
    </div>
  );
}

/** Button + drawer with the filters, for screens without the side panel. */
export function FilterDrawer() {
  const { query, total, pending } = useListing();
  const [open, setOpen] = useState(false);
  const count = activeFilters(query).length;
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        leadingIcon={<SlidersHorizontal aria-hidden />}
        className="lg:hidden"
      >
        Bộ lọc
        {count > 0 ? (
          <span className="font-mono tabular">
            ({count}
            <span className="sr-only"> đang chọn</span>)
          </span>
        ) : null}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        side="left"
        title="Bộ lọc"
        footer={
          <Button fullWidth loading={pending} onClick={() => setOpen(false)}>
            Xem {total} sản phẩm
          </Button>
        }
      >
        <div className="px-5 pb-6">
          <FilterPanel />
        </div>
      </Drawer>
    </>
  );
}

/**
 * Filter groups as a real GET form: without JavaScript the "Áp dụng" button
 * submits every box; with it, each change applies right away.
 */
export function FilterPanel() {
  const { pathname, query, facets, apply } = useListing();
  const formRef = useRef<HTMLFormElement>(null);
  useEarlyChoices(formRef);
  const hasFilters = activeFilters(query).length > 0;

  const applyPrice = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => {
      const digits = String(data.get(name) ?? "").replace(/\D/g, "");
      return digits === "" ? null : Math.min(Number(digits), 1_000_000_000);
    };
    let [min, max] = [read("price_min"), read("price_max")];
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    apply(withFilters(query, { priceMin: min || null, priceMax: max }));
  };

  return (
    <form
      ref={formRef}
      method="get"
      action={pathname}
      onSubmit={applyPrice}
      aria-label="Bộ lọc sản phẩm"
      className="flex flex-col"
    >
      {query.q ? <input type="hidden" name="q" value={query.q} /> : null}
      {query.sort ? (
        <input type="hidden" name="sort" value={query.sort} />
      ) : null}

      <Group>
        <Checkbox
          name="in_stock"
          value="1"
          checked={query.inStock}
          onChange={() =>
            apply(withFilters(query, { inStock: !query.inStock }))
          }
          className="flex w-full py-1 pointer-coarse:py-2.5"
          label={<OptionLabel label="Còn hàng" count={facets.inStockCount} />}
        />
      </Group>

      <PriceFilter />

      {facets.brands.length > 1 || query.brands.length > 0 ? (
        <CheckboxGroup
          legend="Thương hiệu"
          name="brand"
          values={facets.brands}
          selected={query.brands}
          onToggle={(value) => apply(toggleBrand(query, value))}
        />
      ) : null}

      {facets.attributes.map(({ key, values }) => (
        <CheckboxGroup
          key={key}
          legend={PRODUCT_ATTRIBUTE_LABELS[key]}
          name={key}
          values={values}
          selected={query.attributes[key] ?? []}
          onToggle={(value) => apply(toggleAttribute(query, key, value))}
        />
      ))}

      <Button
        variant="ghost"
        size="sm"
        disabled={!hasFilters}
        onClick={() => apply(clearFilters(query))}
        className="mt-4 self-start"
      >
        Xóa bộ lọc
      </Button>
    </form>
  );
}

function Group({ legend, children }: { legend?: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-0.5 border-b border-rule py-4">
      {legend ? (
        <legend className="float-left mb-2 text-sm leading-5 font-semibold">
          {legend}
        </legend>
      ) : (
        <legend className="sr-only">Tình trạng</legend>
      )}
      {children}
    </fieldset>
  );
}

function OptionLabel({ label, count }: { label: string; count: number }) {
  return (
    <>
      {label}{" "}
      <span className="font-mono text-xs text-ink-2 tabular">
        ({count}
        <span className="sr-only"> sản phẩm</span>)
      </span>
    </>
  );
}

function CheckboxGroup({
  legend,
  name,
  values,
  selected,
  onToggle,
}: {
  legend: string;
  name: string;
  values: ReadonlyArray<FacetValue>;
  selected: ReadonlyArray<string>;
  onToggle: (value: string) => void;
}) {
  return (
    <Group legend={legend}>
      {values.map((item) => {
        const checked = selected.includes(item.value);
        return (
          <Checkbox
            key={item.value}
            name={name}
            value={item.value}
            checked={checked}
            // Nothing would be left: say so instead of leading to an empty page.
            disabled={item.count === 0 && !checked}
            onChange={() => onToggle(item.value)}
            className="flex w-full py-1 pointer-coarse:py-2.5"
            label={<OptionLabel label={item.label} count={item.count} />}
          />
        );
      })}
    </Group>
  );
}

function PriceFilter() {
  const { query, facets, apply } = useListing();
  const { priceMin, priceMax } = query;
  const plain = (value: number | null) =>
    value === null ? "" : new Intl.NumberFormat("vi-VN").format(value);
  return (
    <Group legend="Khoảng giá">
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PRICE_PRESETS.map((preset) => {
          const active = preset.min === priceMin && preset.max === priceMax;
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={active}
              onClick={() =>
                apply(
                  withFilters(query, {
                    priceMin: active ? null : preset.min,
                    priceMax: active ? null : preset.max,
                  }),
                )
              }
              className={cn(
                "min-h-8 rounded-xs border px-2.5 text-xs transition-colors duration-150 pointer-coarse:min-h-10",
                active
                  ? "border-ink bg-ink text-paper"
                  : "border-rule-strong hover:border-ink",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      {/* Remounted when the URL changes, so the boxes show the applied range. */}
      <div
        key={`${priceMin ?? ""}-${priceMax ?? ""}`}
        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"
      >
        <Input
          name="price_min"
          inputMode="numeric"
          autoComplete="off"
          maxLength={13}
          aria-label="Giá từ (₫)"
          placeholder={plain(facets.priceBounds?.min ?? 0)}
          defaultValue={plain(priceMin)}
          className="px-2 font-mono text-xs"
        />
        <span aria-hidden className="text-ink-2">
          –
        </span>
        <Input
          name="price_max"
          inputMode="numeric"
          autoComplete="off"
          maxLength={13}
          aria-label="Giá đến (₫)"
          placeholder={plain(facets.priceBounds?.max ?? 0)}
          defaultValue={plain(priceMax)}
          className="px-2 font-mono text-xs"
        />
      </div>
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        className="mt-2 self-start"
      >
        Áp dụng
      </Button>
      {facets.priceBounds && facets.priceBounds.min < facets.priceBounds.max ? (
        <p className="mt-2 text-xs leading-5 text-ink-2">
          Sản phẩm ở đây từ {formatVnd(facets.priceBounds.min)} đến{" "}
          {formatVnd(facets.priceBounds.max)}.
        </p>
      ) : null}
    </Group>
  );
}
