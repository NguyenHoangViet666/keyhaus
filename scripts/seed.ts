/**
 * npm run db:seed [-- --skip-images]
 *
 * Fills an empty, migrated database with the demo data of PLAN 11.
 * Safe to re-run: a database that already has the demo admin is left alone.
 * To start over, use `npm run db:reset` (drop + migrate + seed).
 */
import "./lib/load-env";

import { closeDb } from "@/lib/db/client";

import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "./seed/build";
import { runSeed } from "./seed/index";

async function main() {
  const result = await runSeed({
    writeImages: !process.argv.includes("--skip-images"),
  });
  if (result.status === "skipped") {
    console.log(`Bỏ qua seed: ${result.reason}`);
    console.log("Muốn làm lại từ đầu: npm run db:reset");
    return;
  }
  console.log("Seed xong:");
  for (const [table, rows] of Object.entries(result.counts)) {
    console.log(`  ${table.padEnd(20)} ${rows}`);
  }
  console.log(`  ảnh SVG (public/seed) ${result.imagesWritten}`);
  console.log(
    `Tài khoản demo (mật khẩu ${DEMO_PASSWORD}): ${DEMO_ACCOUNTS.map((a) => a.email).join(", ")}`,
  );
}

main()
  .then(() => closeDb())
  .catch(async (error: unknown) => {
    console.error(error);
    await closeDb();
    process.exitCode = 1;
  });
