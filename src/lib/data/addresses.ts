import "server-only";

import { asc, desc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { db } from "@/lib/db/client";
import { addresses, wards } from "@/lib/db/schema";
import { getProvince } from "@/lib/geo/provinces";

import type { AddressDTO } from "./address-types";

/** The address book of one customer, the default address first (PLAN 5.1). */
export async function listAddresses(userId: number): Promise<AddressDTO[]> {
  const rows = await db
    .select({
      id: addresses.id,
      recipientName: addresses.recipientName,
      phone: addresses.phone,
      provinceCode: addresses.provinceCode,
      ward: addresses.ward,
      street: addresses.street,
      isDefault: addresses.isDefault,
    })
    .from(addresses)
    .where(eq(addresses.userId, userId))
    .orderBy(desc(addresses.isDefault), desc(addresses.id));
  return rows.map((row) => ({
    ...row,
    provinceName: getProvince(row.provinceCode).name,
  }));
}

/** Tag of the ward list, which only an import changes. */
export const WARDS_TAG = "wards";

/**
 * Ward names of a province. The table is empty until somebody imports a file
 * (PLAN 6.8); the form then offers these names while typing.
 */
export async function listWards(provinceCode: string): Promise<string[]> {
  "use cache";
  cacheTag(WARDS_TAG);
  cacheLife("hours");
  const rows = await db
    .select({ name: wards.name })
    .from(wards)
    .where(eq(wards.provinceCode, provinceCode))
    .orderBy(asc(wards.name));
  return rows.map((row) => row.name);
}

/** Whether there is any ward to offer at all. */
export async function hasWards(): Promise<boolean> {
  "use cache";
  cacheTag(WARDS_TAG);
  cacheLife("hours");
  const rows = await db.select({ id: wards.id }).from(wards).limit(1);
  return rows.length > 0;
}
