import "server-only";

import { and, asc, count, eq, inArray, like, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import { db } from "@/lib/db/client";
import { brands, categories, products } from "@/lib/db/schema";
import {
  choiceParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

export type CategoryFilters = {
  q: string;
  shown: "yes" | "no" | null;
};

export const readCategoryFilters = (params: RawParams): CategoryFilters => ({
  q: textParam(params.q),
  shown: choiceParam(params.shown, ["yes", "no"]),
});

export type AdminCategoryRow = {
  id: number;
  name: string;
  slug: string;
  description: string;
  parentId: number | null;
  parentName: string | null;
  sort: number;
  isActive: boolean;
  products: number;
  children: number;
};

/** Rows per value of a foreign key, for the ids on the page. */
async function countBy(
  column:
    | typeof products.categoryId
    | typeof products.brandId
    | typeof categories.parentId,
  ids: ReadonlyArray<number>,
): Promise<(id: number) => number> {
  if (ids.length === 0) return () => 0;
  const rows = await db
    .select({ id: column, total: count() })
    .from(column.table)
    .where(inArray(column, [...ids]))
    .groupBy(column);
  const totals = new Map(rows.map((row) => [row.id, row.total]));
  return (id) => totals.get(id) ?? 0;
}

export function listCategories(
  filters: CategoryFilters,
  page: number,
): Promise<PageOf<AdminCategoryRow>> {
  const parent = alias(categories, "parent");
  const text = containing(filters.q);
  const where = and(
    filters.q === ""
      ? undefined
      : or(like(categories.name, text), like(categories.slug, text)),
    filters.shown
      ? eq(categories.isActive, filters.shown === "yes")
      : undefined,
  );
  return pageOf(
    page,
    () => db.$count(categories, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          description: categories.description,
          parentId: categories.parentId,
          parentName: parent.name,
          sort: categories.sort,
          isActive: categories.isActive,
        })
        .from(categories)
        .leftJoin(parent, eq(parent.id, categories.parentId))
        .where(where)
        .orderBy(
          sql`COALESCE(${parent.sort}, ${categories.sort})`,
          sql`COALESCE(${categories.parentId}, ${categories.id})`,
          sql`${categories.parentId} IS NOT NULL`,
          asc(categories.sort),
          asc(categories.id),
        )
        .limit(limit)
        .offset(offset);
      const ids = rows.map((row) => row.id);
      const [goods, children] = await Promise.all([
        countBy(products.categoryId, ids),
        countBy(categories.parentId, ids),
      ]);
      return rows.map((row) => ({
        ...row,
        products: goods(row.id),
        children: children(row.id),
      }));
    },
  );
}

/** Categories that can have children: the first level. */
export async function parentChoices(): Promise<
  Array<{ value: string; label: string }>
> {
  const rows = await db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(sql`${categories.parentId} IS NULL`)
    .orderBy(asc(categories.sort), asc(categories.id));
  return rows.map((row) => ({ value: String(row.id), label: row.name }));
}

export type AdminBrandRow = {
  id: number;
  name: string;
  slug: string;
  description: string;
  logoUrl: string | null;
  products: number;
};

export function listBrands(
  q: string,
  page: number,
): Promise<PageOf<AdminBrandRow>> {
  const text = containing(q);
  const where =
    q === "" ? undefined : or(like(brands.name, text), like(brands.slug, text));
  return pageOf(
    page,
    () => db.$count(brands, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: brands.id,
          name: brands.name,
          slug: brands.slug,
          description: brands.description,
          logoUrl: brands.logoUrl,
        })
        .from(brands)
        .where(where)
        .orderBy(asc(brands.name), asc(brands.id))
        .limit(limit)
        .offset(offset);
      const goods = await countBy(
        products.brandId,
        rows.map((row) => row.id),
      );
      return rows.map((row) => ({ ...row, products: goods(row.id) }));
    },
  );
}
