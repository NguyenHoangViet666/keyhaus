/**
 * Lists kept in `localStorage` (PLAN Phase 4): recently viewed (max 12) and
 * compare (max 3). Pure functions; the React hook is
 * `src/components/shop/use-stored-list.ts`.
 */

export const RECENTLY_VIEWED_KEY = "kh:recently-viewed";
export const RECENTLY_VIEWED_MAX = 12;
export const COMPARE_KEY = "kh:compare";

/** Product ids from storage. Anything malformed counts as an empty list. */
export function parseStoredIds(raw: string | null, max: number): number[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const ids = value.filter(
    (item): item is number => Number.isSafeInteger(item) && item > 0,
  );
  return [...new Set(ids)].slice(0, max);
}

/** Most recent first, no duplicates, oldest entries fall off. */
export function pushRecent(
  ids: ReadonlyArray<number>,
  id: number,
  max = RECENTLY_VIEWED_MAX,
): number[] {
  return [id, ...ids.filter((item) => item !== id)].slice(0, max);
}

export type ToggleOutcome = {
  ids: number[];
  outcome: "added" | "removed" | "full";
};

/** Adds or removes an id; a full list is left alone and reported as "full". */
export function toggleLimited(
  ids: ReadonlyArray<number>,
  id: number,
  max: number,
): ToggleOutcome {
  if (ids.includes(id)) {
    return { ids: ids.filter((item) => item !== id), outcome: "removed" };
  }
  if (ids.length >= max) return { ids: [...ids], outcome: "full" };
  return { ids: [...ids, id], outcome: "added" };
}
