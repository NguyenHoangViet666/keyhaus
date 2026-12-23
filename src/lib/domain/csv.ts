/** CSV output (PLAN Phase 8). Pure functions. */

/** Excel only reads UTF-8 correctly when the file begins with this mark. */
export const CSV_BOM = "\uFEFF";

/**
 * One cell. Text that a spreadsheet would run as a formula gets a leading
 * apostrophe, because names and notes are typed by customers. Numbers are
 * passed as numbers and stay numbers, negative ones included.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(value)
    ? `'${value}`
    : value;
  return /[",\r\n]/.test(safe) || safe !== safe.trim()
    ? `"${safe.replace(/"/g, '""')}"`
    : safe;
}

/** One line, ended the way RFC 4180 wants it. */
export const csvLine = (cells: ReadonlyArray<string | number | null>): string =>
  `${cells.map(csvCell).join(",")}\r\n`;
