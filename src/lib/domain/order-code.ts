/** Public order codes (PLAN 3.2): `KH261219-7XQ4M`. Pure. */

/** Base32 without the ambiguous 0/O/1/I. */
export const ORDER_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const SUFFIX_LENGTH = 5;

export const ORDER_CODE_PATTERN = /^KH\d{6}-[2-9A-HJ-NP-Z]{5}$/;

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "2-digit",
  month: "2-digit",
  day: "2-digit",
});

/** 2026-12-19T20:00:00Z -> "261220": the day in Vietnam. */
function yyMMdd(date: Date): string {
  const parts = Object.fromEntries(
    dayFormatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.year}${parts.month}${parts.day}`;
}

/** `random` holds one byte per character; 256 is a multiple of 32: no bias. */
export function orderCode(placedAt: Date, random: Uint8Array): string {
  if (random.length < SUFFIX_LENGTH) {
    throw new RangeError(`Expected ${SUFFIX_LENGTH} random bytes`);
  }
  const suffix = Array.from(
    random.subarray(0, SUFFIX_LENGTH),
    (byte) => ORDER_CODE_ALPHABET[byte % ORDER_CODE_ALPHABET.length],
  ).join("");
  return `KH${yyMMdd(placedAt)}-${suffix}`;
}
