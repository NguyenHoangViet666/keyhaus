import "server-only";

import { and, eq, exists, inArray, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { productAttributes, products, variants } from "@/lib/db/schema";
import type { CatalogQuery } from "@/lib/domain/catalog-query";
import {
  PRODUCT_ATTRIBUTE_KEYS,
  type ProductAttributeKey,
} from "@/lib/domain/enums";
import { normalize, searchTerms, toBooleanModeQuery } from "@/lib/domain/text";

import type { SearchMatch } from "./catalog-types";

/** WHERE clauses of product lists (PLAN 6.12, 8.1). */

/** Active product with at least one variant to sell: the only public ones. */
export function isListed(): SQL {
  return and(
    eq(products.status, "active"),
    exists(
      db
        .select({ one: sql`1` })
        .from(variants)
        .where(
          and(eq(variants.productId, products.id), eq(variants.isActive, true)),
        ),
    ),
  )!;
}

export function hasStock(): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(variants)
      .where(
        and(
          eq(variants.productId, products.id),
          eq(variants.isActive, true),
          sql`${variants.stock} > 0`,
        ),
      ),
  );
}

function hasAttribute(key: ProductAttributeKey, values: string[]): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(productAttributes)
      .where(
        and(
          eq(productAttributes.productId, products.id),
          eq(productAttributes.attrKey, key),
          inArray(productAttributes.attrValue, values),
        ),
      ),
  );
}

export type FacetName = "brand" | "price" | "in_stock" | ProductAttributeKey;

/**
 * Filters of the URL as SQL. `except` leaves one group out, which is how the
 * numbers next to that group's own options are counted.
 */
export function filterConditions(
  query: CatalogQuery,
  brandIds: ReadonlyArray<number>,
  except?: FacetName,
): SQL[] {
  const conditions: SQL[] = [];
  if (query.brands.length > 0 && except !== "brand") {
    // An unknown brand matches nothing rather than being ignored.
    conditions.push(
      brandIds.length > 0
        ? inArray(products.brandId, [...brandIds])
        : sql`FALSE`,
    );
  }
  for (const key of PRODUCT_ATTRIBUTE_KEYS) {
    const values = query.attributes[key];
    if (values && values.length > 0 && except !== key) {
      conditions.push(hasAttribute(key, values));
    }
  }
  if (except !== "price") {
    if (query.priceMin !== null) {
      conditions.push(sql`${products.minPrice} >= ${query.priceMin}`);
    }
    if (query.priceMax !== null) {
      conditions.push(sql`${products.minPrice} <= ${query.priceMax}`);
    }
  }
  if (query.inStock && except !== "in_stock") conditions.push(hasStock());
  return conditions;
}

/** InnoDB does not index words shorter than this (`innodb_ft_min_token_size`). */
const FULLTEXT_MIN_LENGTH = 3;

/** Entries of InnoDB's default stopword list with 3+ letters: not indexed. */
const FULLTEXT_STOPWORDS = new Set([
  "about",
  "are",
  "com",
  "for",
  "from",
  "how",
  "that",
  "the",
  "this",
  "und",
  "was",
  "what",
  "when",
  "where",
  "who",
  "will",
  "with",
  "www",
]);

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

export type SearchClause = { where: SQL; score: SQL | null };

/** Every word must be there, each as the beginning of a word. */
function matchAll(q: string): SearchClause | null {
  const terms = searchTerms(q);
  if (terms.length === 0) return null;
  const indexed = terms.filter(
    (term) =>
      term.length >= FULLTEXT_MIN_LENGTH && !FULLTEXT_STOPWORDS.has(term),
  );
  // "75" or "de" never reach the full-text index: look them up as text.
  const others = terms.filter((term) => !indexed.includes(term));
  const against = indexed.map((term) => `+${term}*`).join(" ");
  const score =
    against === ""
      ? null
      : sql`MATCH(${products.searchText}) AGAINST(${against} IN BOOLEAN MODE)`;
  const where = and(
    score ?? undefined,
    ...others.map((term) =>
      or(
        sql`${products.searchText} LIKE ${`${escapeLike(term)}%`}`,
        sql`${products.searchText} LIKE ${`% ${escapeLike(term)}%`}`,
      ),
    ),
  );
  return where ? { where, score } : null;
}

/** Any of the words (the boolean-mode query of PLAN 6.12). */
function matchSome(q: string): SearchClause | null {
  const against = toBooleanModeQuery(q);
  if (against === "") return null;
  const score = sql`MATCH(${products.searchText}) AGAINST(${against} IN BOOLEAN MODE)`;
  return { where: score, score };
}

/** Last resort of PLAN 6.12: `LIKE %q%` on the normalized text. */
function matchSubstring(q: string): SearchClause | null {
  const text = normalize(q);
  if (text === "") return null;
  return {
    where: sql`${products.searchText} LIKE ${`%${escapeLike(text)}%`}`,
    score: null,
  };
}

export const SEARCH_STEPS: ReadonlyArray<{
  match: Exclude<SearchMatch, null>;
  build: (q: string) => SearchClause | null;
}> = [
  { match: "all", build: matchAll },
  { match: "some", build: matchSome },
  { match: "substring", build: matchSubstring },
];
