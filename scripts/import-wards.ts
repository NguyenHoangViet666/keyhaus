/**
 * Imports wards/communes from a CSV into `wards` (PLAN 6.8).
 *
 *   npm run db:import-wards -- path/to/wards.csv
 *
 * CSV format: header `province_code,name`, one ward per line, UTF-8.
 * The whole file is validated first; nothing is written if any line is bad.
 * Wards already in the table (same province + exact name) are skipped, so the
 * script can be re-run safely.
 */
import "./lib/load-env";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { closeDb } from "@/lib/db/client";
import { wards } from "@/lib/db/schema";
import { withTransaction } from "@/lib/db/tx";
import { parseWardsCsv } from "@/lib/geo/wards-csv";

const BATCH_SIZE = 500;

async function main(): Promise<number> {
  const file = process.argv[2];
  if (!file) {
    console.error("Cách dùng: npm run db:import-wards -- <file.csv>");
    return 1;
  }

  const csv = await readFile(path.resolve(file), "utf8");
  const parsed = parseWardsCsv(csv);
  if (!parsed.ok) {
    console.error(`File không hợp lệ, chưa ghi gì vào DB:`);
    for (const error of parsed.errors) console.error(`  - ${error}`);
    return 1;
  }

  const inserted = await withTransaction(async (tx) => {
    const existing = await tx
      .select({ provinceCode: wards.provinceCode, name: wards.name })
      .from(wards);
    const known = new Set(existing.map((w) => `${w.provinceCode}|${w.name}`));
    const fresh = parsed.rows.filter(
      (row) => !known.has(`${row.provinceCode}|${row.name}`),
    );
    for (let i = 0; i < fresh.length; i += BATCH_SIZE) {
      await tx.insert(wards).values(fresh.slice(i, i + BATCH_SIZE));
    }
    return fresh.length;
  });

  console.log(
    `Đã thêm ${inserted} xã/phường (bỏ qua ${parsed.rows.length - inserted} đã có, ${parsed.duplicates} dòng trùng trong file).`,
  );
  return 0;
}

main()
  .then(async (code) => {
    await closeDb();
    process.exitCode = code;
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await closeDb();
    process.exitCode = 1;
  });
