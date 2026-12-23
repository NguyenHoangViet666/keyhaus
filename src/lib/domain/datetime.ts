/**
 * Display helpers for times (PLAN 3.2): the database stores UTC, people read
 * Vietnam time. Pure, no Next.js imports.
 */

export const VN_TIME_ZONE = "Asia/Ho_Chi_Minh";

const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hourCycle: "h23",
});

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function parts(formatter: Intl.DateTimeFormat, date: Date) {
  const result: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of formatter.formatToParts(date))
    result[part.type] = part.value;
  return result;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
/** Vietnam is 7 hours ahead of UTC all year, there is no summer time. */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Midnight in Vietnam that began the day of `date`. */
export function startOfDayVN(date: Date): Date {
  const local = date.getTime() + VN_OFFSET_MS;
  return new Date(Math.floor(local / DAY_MS) * DAY_MS - VN_OFFSET_MS);
}

/** 2026-12-19T07:05:00Z -> "14:05 19/12/2026" (Vietnam time). */
export function formatDateTimeVN(date: Date): string {
  const p = parts(dateTimeFormatter, date);
  return `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}`;
}

/** 2026-12-19T20:00:00Z -> "20/12/2026" (Vietnam date). */
export function formatDateVN(date: Date): string {
  const p = parts(dateFormatter, date);
  return `${p.day}/${p.month}/${p.year}`;
}

/** Clock on a wall in Vietnam, as if it were UTC: only for `toISOString`. */
const localIso = (date: Date): string =>
  new Date(date.getTime() + VN_OFFSET_MS).toISOString();

/** 2026-12-19T20:00:00Z -> "2026-12-20", the calendar day in Vietnam. */
export const vnDayKey = (date: Date): string => localIso(date).slice(0, 10);

/** Value of an `<input type="datetime-local">` in Vietnam time. */
export const toVnInput = (date: Date): string => localIso(date).slice(0, 16);

/** The other way round; null for anything but a real date and time. */
export function fromVnInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(
    value,
  );
  if (!match) return null;
  const local = Date.parse(`${value.slice(0, 16)}:00.000Z`);
  if (Number.isNaN(local)) return null;
  const date = new Date(local - VN_OFFSET_MS);
  // "2026-02-31" is parsed as 3 March by some engines.
  return toVnInput(date) === value.slice(0, 16) ? date : null;
}

/** Midnight that begins `day` ("2026-12-20") in Vietnam, or null. */
export const vnDayStart = (day: string): Date | null =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) ? fromVnInput(`${day}T00:00`) : null;
