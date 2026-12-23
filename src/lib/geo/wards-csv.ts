import Papa from "papaparse";

import { findProvince } from "./provinces";

/**
 * Parser for the optional ward list (PLAN 6.8), used by `scripts/import-wards.ts`.
 *
 * Expected CSV (UTF-8, header row required, extra columns ignored):
 *
 *     province_code,name
 *     HN,Phường Ba Đình
 *     HY,Xã Văn Giang
 *
 * `province_code` must be one of the 34 codes in `provinces.ts`. All-or-nothing:
 * any bad row makes the whole file invalid, with errors per CSV line.
 */

export type WardRow = { provinceCode: string; name: string };

export type WardsCsvResult =
  | { ok: true; rows: WardRow[]; duplicates: number }
  | { ok: false; errors: string[] };

const MAX_NAME_LENGTH = 120;

export function parseWardsCsv(csvText: string): WardsCsvResult {
  const parsed = Papa.parse<Record<string, string | undefined>>(
    csvText.replace(/^\uFEFF/, ""),
    {
      header: true,
      delimiter: ",",
      // Blank lines are kept (and skipped below) so that record index + 2 is
      // the line number shown in error messages.
      skipEmptyLines: false,
      transformHeader: (header) => header.trim().toLowerCase(),
    },
  );

  const isBlank = (record: Record<string, string | undefined> | undefined) =>
    record !== undefined &&
    Object.values(record).every((value) => (value ?? "").trim() === "");

  const errors: string[] = parsed.errors
    .filter(
      (error) => error.row === undefined || !isBlank(parsed.data[error.row]),
    )
    .map((error) => `Dòng ${(error.row ?? 0) + 2}: ${error.message}`);

  const fields = parsed.meta.fields ?? [];
  if (!fields.includes("province_code") || !fields.includes("name")) {
    return {
      ok: false,
      errors: ['Thiếu cột: file cần có dòng tiêu đề "province_code,name".'],
    };
  }

  const rows: WardRow[] = [];
  const seen = new Set<string>();
  let duplicates = 0;

  parsed.data.forEach((record, index) => {
    if (isBlank(record)) return;
    const line = index + 2; // header is line 1
    const rawCode = (record.province_code ?? "").trim();
    const name = (record.name ?? "")
      .normalize("NFC")
      .replace(/\s+/g, " ")
      .trim();
    const province = findProvince(rawCode);

    if (!province) {
      errors.push(`Dòng ${line}: mã tỉnh/thành "${rawCode}" không hợp lệ.`);
      return;
    }
    if (name === "") {
      errors.push(`Dòng ${line}: thiếu tên xã/phường.`);
      return;
    }
    if (name.length > MAX_NAME_LENGTH) {
      errors.push(
        `Dòng ${line}: tên xã/phường dài quá ${MAX_NAME_LENGTH} ký tự.`,
      );
      return;
    }

    const key = `${province.code}|${name.toLocaleLowerCase("vi")}`;
    if (seen.has(key)) {
      duplicates += 1;
      return;
    }
    seen.add(key);
    rows.push({ provinceCode: province.code, name });
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, rows, duplicates };
}
