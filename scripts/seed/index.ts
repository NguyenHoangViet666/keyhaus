/**
 * Seed runner (PLAN 11). Idempotent: if the demo admin already exists the
 * seed is considered applied and nothing is written, so running it twice never
 * duplicates data. Everything is inserted in one transaction: a failed seed
 * leaves the database as it was.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { count, eq } from "drizzle-orm";
import type { MySqlInsertValue, MySqlTable } from "drizzle-orm/mysql-core";

import { getEnv } from "@/lib/env";
import { db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";

import {
  buildSeedData,
  DEMO_ACCOUNTS,
  SEED_IMAGE_DIR,
  type SeedData,
} from "./build";

export type SeedResult =
  | { status: "skipped"; reason: string }
  | { status: "seeded"; counts: Record<string, number>; imagesWritten: number };

export type RunSeedOptions = {
  /** Time base for the generated history. Defaults to the current time. */
  now?: Date;
  /** Write the SVG pictures to `public/seed/` (default true). Tests pass false. */
  writeImages?: boolean;
};

const INSERT_CHUNK = 250;

/** Writes the generated pictures. Output is deterministic, so this is safe to repeat. */
export async function writeSeedImages(
  images: SeedData["images"],
): Promise<number> {
  const dir = path.join(process.cwd(), "public", SEED_IMAGE_DIR);
  await mkdir(dir, { recursive: true });
  for (const image of images) {
    await writeFile(path.join(dir, image.file), image.svg, "utf8");
  }
  return images.length;
}

async function insertAll<TTable extends MySqlTable>(
  tx: Tx,
  table: TTable,
  rows: Array<MySqlInsertValue<TTable>>,
) {
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    await tx.insert(table).values(rows.slice(i, i + INSERT_CHUNK));
  }
}

const ADMIN_EMAIL = DEMO_ACCOUNTS[0].email;

/** The seed marks itself through the demo admin account. */
async function isSeeded(runner: Pick<Tx, "select">): Promise<boolean> {
  const [existingAdmin] = await runner
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, ADMIN_EMAIL))
    .limit(1);
  return existingAdmin !== undefined;
}

const skipped = (): SeedResult => ({
  status: "skipped",
  reason: `${ADMIN_EMAIL} already exists: the seed has already been applied.`,
});

export async function runSeed(
  options: RunSeedOptions = {},
): Promise<SeedResult> {
  const now = options.now ?? new Date();

  // Cheap check first: building the data hashes passwords (slow bcrypt).
  if (await isSeeded(db)) return skipped();

  const data = await buildSeedData({
    now,
    warehouseProvinceCode: getEnv().WAREHOUSE_PROVINCE_CODE,
  });

  let imagesWritten = 0;
  if (options.writeImages !== false) {
    imagesWritten = await writeSeedImages(data.images);
  }

  const outcome = await withTransaction(
    async (tx): Promise<"skipped" | "seeded"> => {
      // Checked again inside the transaction in case two seeds race.
      if (await isSeeded(tx)) return "skipped";

      const [userCount] = await tx
        .select({ value: count() })
        .from(schema.users);
      const [productCount] = await tx
        .select({ value: count() })
        .from(schema.products);
      if ((userCount?.value ?? 0) > 0 || (productCount?.value ?? 0) > 0) {
        throw new Error(
          "Database already has data that did not come from the seed. Run `npm run db:reset` to start from an empty database.",
        );
      }

      // Parents before children (foreign keys).
      await insertAll(tx, schema.users, data.users);
      await insertAll(tx, schema.addresses, data.addresses);
      await insertAll(tx, schema.categories, data.categories);
      await insertAll(tx, schema.brands, data.brands);
      await insertAll(tx, schema.products, data.products);
      await insertAll(tx, schema.productAttributes, data.productAttributes);
      await insertAll(tx, schema.productImages, data.productImages);
      await insertAll(tx, schema.variants, data.variants);
      await insertAll(tx, schema.flashSales, data.flashSales);
      await insertAll(tx, schema.flashSaleItems, data.flashSaleItems);
      await insertAll(tx, schema.coupons, data.coupons);
      await insertAll(tx, schema.orders, data.orders);
      await insertAll(tx, schema.orderItems, data.orderItems);
      await insertAll(tx, schema.orderEvents, data.orderEvents);
      await insertAll(tx, schema.payments, data.payments);
      await insertAll(tx, schema.couponRedemptions, data.couponRedemptions);
      await insertAll(tx, schema.inventoryMovements, data.inventoryMovements);
      await insertAll(tx, schema.pointLedger, data.pointLedger);
      await insertAll(tx, schema.reviews, data.reviews);
      await insertAll(tx, schema.productQuestions, data.productQuestions);
      await insertAll(tx, schema.returnRequests, data.returnRequests);
      await insertAll(tx, schema.returnItems, data.returnItems);
      await insertAll(tx, schema.carts, data.carts);
      await insertAll(tx, schema.cartItems, data.cartItems);
      await insertAll(tx, schema.wishlistItems, data.wishlistItems);
      await insertAll(tx, schema.stockSubscriptions, data.stockSubscriptions);
      await insertAll(tx, schema.banners, data.banners);
      await insertAll(tx, schema.auditLogs, data.auditLogs);
      return "seeded";
    },
  );

  if (outcome === "skipped") return skipped();

  const counts: Record<string, number> = {};
  for (const [key, rows] of Object.entries(data)) {
    if (key !== "images") counts[key] = (rows as unknown[]).length;
  }
  return { status: "seeded", counts, imagesWritten };
}
