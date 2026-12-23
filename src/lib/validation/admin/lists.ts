import { vnDayStart, DAY_MS } from "@/lib/domain/datetime";
import { firstParam } from "@/lib/search-params";

/**
 * Filters of admin lists, read from the URL. Junk is dropped instead of
 * refused: a list never fails because of a link somebody shortened.
 */

export type RawParams = Record<string, string | string[] | undefined>;

export const textParam = (value: RawParams[string]): string =>
  firstParam(value).trim().replace(/\s+/g, " ").slice(0, 100);

export function choiceParam<const T extends string>(
  value: RawParams[string],
  choices: ReadonlyArray<T>,
): T | null {
  const wanted = firstParam(value);
  return choices.find((choice) => choice === wanted) ?? null;
}

export function idParam(value: RawParams[string]): number | null {
  const wanted = firstParam(value);
  return /^[1-9]\d{0,14}$/.test(wanted) ? Number(wanted) : null;
}

/** "2026-12-23", or null. */
export function dayParam(value: RawParams[string]): string | null {
  const wanted = firstParam(value);
  return vnDayStart(wanted) ? wanted : null;
}

/** Moments between two days in Vietnam, both included. */
export function dayRange(from: string | null, to: string | null) {
  const last = to ? vnDayStart(to) : null;
  return {
    start: from ? vnDayStart(from) : null,
    /** First moment after the last day. */
    end: last ? new Date(last.getTime() + DAY_MS) : null,
  };
}
