import { z } from "zod";

import {
  PRODUCT_SORTS,
  type AttributeFilters,
  type CatalogQuery,
} from "@/lib/domain/catalog-query";
import { PRODUCT_ATTRIBUTE_KEYS } from "@/lib/domain/enums";
import { parsePageParam, type SearchParamsRecord } from "@/lib/ui/pagination";

/**
 * Everything a visitor can put in a catalog URL (PLAN 13: zod + length caps).
 * A shared link must never crash, so junk is dropped instead of rejected.
 * The result is canonical (trimmed, unique, sorted): equal filters share one
 * cache entry.
 */

/** Longest search text; the search box has the same `maxLength`. */
export const SEARCH_MAX_LENGTH = 60;

const MAX_VALUES_PER_FILTER = 12;
const MAX_PRICE = 1_000_000_000;

const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(191);
const attributeValueSchema = z.string().trim().min(1).max(80);

/** "1000000", "1.000.000" and "1 000 000₫" are all one million. */
const priceSchema = z
  .string()
  .transform((value) => value.replace(/[.,\s₫đ]/g, ""))
  .pipe(z.string().regex(/^\d{1,10}$/))
  .transform(Number)
  .pipe(z.number().int().min(0).max(MAX_PRICE));

export const searchTextSchema = z
  .string()
  .transform((value) =>
    value.replace(/\s+/g, " ").trim().slice(0, SEARCH_MAX_LENGTH).trim(),
  );

const sortSchema = z.enum(PRODUCT_SORTS);

type Raw = string | ReadonlyArray<string> | undefined;

const asList = (raw: Raw): ReadonlyArray<string> =>
  raw === undefined ? [] : typeof raw === "string" ? [raw] : raw;

function parseList(raw: Raw, schema: z.ZodType<string>): string[] {
  const values = new Set<string>();
  for (const item of asList(raw)) {
    const parsed = schema.safeParse(item);
    if (parsed.success) values.add(parsed.data);
    if (values.size >= MAX_VALUES_PER_FILTER) break;
  }
  return [...values].sort();
}

function parseOne<T>(raw: Raw, schema: z.ZodType<T>): T | null {
  const [first] = asList(raw);
  if (first === undefined) return null;
  const parsed = schema.safeParse(first);
  return parsed.success ? parsed.data : null;
}

export function parseCatalogQuery(params: SearchParamsRecord): CatalogQuery {
  const attributes: AttributeFilters = {};
  for (const key of PRODUCT_ATTRIBUTE_KEYS) {
    const values = parseList(params[key], attributeValueSchema);
    if (values.length > 0) attributes[key] = values;
  }

  let priceMin = parseOne(params.price_min, priceSchema);
  let priceMax = parseOne(params.price_max, priceSchema);
  if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
    [priceMin, priceMax] = [priceMax, priceMin];
  }

  return {
    q: parseOne(params.q, searchTextSchema) ?? "",
    brands: parseList(params.brand, slugSchema),
    attributes,
    priceMin: priceMin === 0 ? null : priceMin,
    priceMax,
    inStock: parseOne(params.in_stock, z.string()) === "1",
    sort: parseOne(params.sort, sortSchema),
    page: parsePageParam(params.page),
  };
}

/** `/api/search/suggest?q=`: at least 2 characters (PLAN 6.12). */
export const suggestQuerySchema = z.object({
  q: searchTextSchema.pipe(z.string().min(2)),
});

const idSchema = z.coerce
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);

/** "3,1,3,x" -> [3, 1]: order kept, duplicates and junk dropped. */
export function parseIdList(raw: Raw, max: number): number[] {
  const ids = new Set<number>();
  for (const part of asList(raw).join(",").split(",")) {
    if (ids.size >= max) break;
    if (!/^\d{1,16}$/.test(part.trim())) continue;
    const parsed = idSchema.safeParse(part.trim());
    if (parsed.success) ids.add(parsed.data);
  }
  return [...ids];
}

/** `/api/products/[id]/reviews?stars=&page=`. */
export const reviewListSchema = z.object({
  productId: idSchema,
  stars: z.coerce.number().int().min(1).max(5).nullable().catch(null),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
