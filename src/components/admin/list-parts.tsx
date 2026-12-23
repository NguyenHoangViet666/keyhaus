import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select, type SelectOption } from "@/components/ui/select";
import type { PageOf } from "@/lib/data/admin/paging";

import { FilterForm } from "./filter-form";

/** Filters of a list as they are on the URL; null or "" = not used. */
export type FilterValues = Readonly<Record<string, string | null>>;

export const usedFilters = (filters: FilterValues): Record<string, string> =>
  Object.fromEntries(
    Object.entries(filters).flatMap(([key, value]) =>
      value ? [[key, value]] : [],
    ),
  );

/** Filter bar whose inputs follow the URL, also after back and forward. */
export function FilterBar({
  pathname,
  filters,
  children,
}: {
  pathname: string;
  filters: FilterValues;
  children: ReactNode;
}) {
  const used = usedFilters(filters);
  return (
    <FilterForm
      key={JSON.stringify(used)}
      pathname={pathname}
      active={Object.keys(used).length > 0}
    >
      {children}
    </FilterForm>
  );
}

export function SearchFilter({
  value,
  label = "Tìm",
  placeholder,
}: {
  value: string;
  label?: string;
  placeholder: string;
}) {
  return (
    <Field label={label} className="col-span-2 lg:w-72">
      <Input
        type="search"
        name="q"
        defaultValue={value}
        placeholder={placeholder}
        maxLength={100}
      />
    </Field>
  );
}

export function SelectFilter({
  name,
  label,
  value,
  options,
  all = "Tất cả",
}: {
  name: string;
  label: string;
  value: string | null;
  options: ReadonlyArray<SelectOption>;
  all?: string;
}) {
  return (
    <Field label={label} className="lg:w-48">
      <Select
        name={name}
        defaultValue={value ?? ""}
        options={[{ value: "", label: all }, ...options]}
      />
    </Field>
  );
}

export function DayFilter({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: string | null;
}) {
  return (
    <Field label={label} className="lg:w-40">
      <Input type="date" name={name} defaultValue={value ?? ""} />
    </Field>
  );
}

/** Options of a select out of a `Record<value, label>`. */
export const optionsOf = (labels: Readonly<Record<string, string>>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

/** The table of a list, or a sentence when nothing matches. */
export function ListResult({
  page,
  pathname,
  filters,
  scope,
  unit,
  empty,
  children,
}: {
  page: PageOf<unknown>;
  pathname: string;
  filters: FilterValues;
  /** What the list is about, e.g. one variant: on the URL, but no filter. */
  scope?: Readonly<Record<string, string>>;
  /** "đơn", "sản phẩm": what the count counts. */
  unit: string;
  /** Nothing in the list at all: why, and what to do about it. */
  empty: { title: string; description?: string; action: ReactNode };
  children: ReactNode;
}) {
  const used = usedFilters(filters);
  if (page.total === 0) {
    return Object.keys(used).length > 0 ? (
      <EmptyState
        title={`Không có ${unit} nào khớp bộ lọc`}
        description="Đổi từ khóa hoặc bỏ bớt điều kiện lọc."
        action={
          <Link
            href={pathname}
            className={buttonClasses({ variant: "secondary" })}
          >
            Bỏ hết bộ lọc
          </Link>
        }
      />
    ) : (
      <EmptyState {...empty} />
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="font-mono text-xs text-ink-2" aria-live="polite">
        {page.total.toLocaleString("vi-VN")} {unit}
        {page.totalPages > 1 ? `, trang ${page.page}/${page.totalPages}` : ""}
      </p>
      {children}
      <Pagination
        pathname={pathname}
        searchParams={{ ...scope, ...used }}
        page={page.page}
        totalPages={page.totalPages}
      />
    </div>
  );
}
