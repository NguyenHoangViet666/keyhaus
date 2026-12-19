/**
 * Vietnamese text helpers for search and URLs (PLAN 6.12). Pure functions.
 */

/** Combining diacritical marks left over after NFD decomposition. */
const COMBINING_MARKS = /[\u0300-\u036f]/g;

/**
 * Lowercase, strip Vietnamese diacritics (`đ` -> `d`), collapse whitespace.
 * "  Bàn  PHÍM Đắk Lắk " -> "ban phim dak lak".
 */
export function normalize(input: string): string {
  return input
    .normalize("NFD")
    .replace(COMBINING_MARKS, "")
    .replace(/[đĐ]/g, (char) => (char === "đ" ? "d" : "D"))
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * URL slug: normalized, only `a-z0-9`, words joined by single dashes.
 * "Bàn phím 75%" -> "ban-phim-75", "Slate & Co." -> "slate-co".
 * Cut at `maxLength` without leaving a trailing dash.
 */
export function slugify(input: string, maxLength = 191): string {
  return normalize(input)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}

/**
 * Builds `products.search_text`: every part normalized, words de-duplicated
 * (first occurrence wins), joined by spaces. Empty parts are skipped.
 */
export function buildSearchText(
  parts: ReadonlyArray<string | null | undefined>,
): string {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    for (const word of normalize(part).split(" ")) {
      if (word !== "" && !seen.has(word)) {
        seen.add(word);
        words.push(word);
      }
    }
  }
  return words.join(" ");
}

/** Search words of a user query: normalized, punctuation dropped, at most `limit` words. */
export function searchTerms(query: string, limit = 8): string[] {
  return normalize(query)
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word !== "")
    .slice(0, limit);
}

/**
 * `AGAINST(? IN BOOLEAN MODE)` string: each search word gets a trailing `*`
 * (prefix match). Operator characters never reach MySQL because
 * `searchTerms` keeps only `a-z0-9`. Returns "" when nothing is searchable.
 */
export function toBooleanModeQuery(query: string): string {
  return searchTerms(query)
    .map((word) => `${word}*`)
    .join(" ");
}
