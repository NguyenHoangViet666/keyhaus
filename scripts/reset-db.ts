/**
 * npm run db:reset [-- --no-seed] [-- --skip-images]
 *
 * Drops every table of the database in DATABASE_URL, applies all migrations,
 * then seeds. Refuses to run unless the database is `keyhaus` or `keyhaus_*`
 * and NODE_ENV is not production. Never drops the database itself or touches
 * any other database.
 */
import "./lib/load-env";

import { closeDb } from "@/lib/db/client";
import {
  currentDatabaseName,
  dropAllTables,
  runMigrations,
} from "@/lib/db/reset";

import { runSeed } from "./seed/index";

async function main() {
  const database = await currentDatabaseName();
  const dropped = await dropAllTables();
  console.log(`[${database}] Đã xóa ${dropped.length} bảng.`);
  await runMigrations();
  console.log(`[${database}] Đã chạy migration.`);
  if (process.argv.includes("--no-seed")) return;
  const result = await runSeed({
    writeImages: !process.argv.includes("--skip-images"),
  });
  if (result.status === "skipped")
    throw new Error(`Seed bị bỏ qua sau reset: ${result.reason}`);
  const summary = ["products", "variants", "orders", "reviews", "users"]
    .map((table) => `${table} ${result.counts[table] ?? 0}`)
    .join(", ");
  console.log(`[${database}] Seed xong: ${summary}.`);
}

main()
  .then(() => closeDb())
  .catch(async (error: unknown) => {
    console.error(error);
    await closeDb();
    process.exitCode = 1;
  });
