import "server-only";

import { and, desc, eq, ne } from "drizzle-orm";

import { addresses } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { MAX_ADDRESSES } from "@/lib/domain/addresses";
import { lockUser } from "@/lib/orders/locks";

/**
 * Address book (PLAN 5.1): at most 10 addresses, and exactly one default as
 * soon as there is one. Every function takes the owner; an address of
 * somebody else does not exist here. The user row is locked first, so two
 * tabs cannot end up with two defaults or an 11th address. Orders keep their
 * own copy of the address, so nothing here changes a placed order.
 */

export type AddressInput = {
  recipientName: string;
  phone: string;
  provinceCode: string;
  ward: string;
  street: string;
  isDefault: boolean;
};

export type AddressChange =
  { ok: true; id: number } | { ok: false; reason: "not_found" | "full" };

const NOT_FOUND: AddressChange = { ok: false, reason: "not_found" };

const lockAddresses = (tx: Tx, userId: number) =>
  tx
    .select({ id: addresses.id, isDefault: addresses.isDefault })
    .from(addresses)
    .where(eq(addresses.userId, userId))
    .orderBy(desc(addresses.id))
    .for("update");

const own = (userId: number, id: number) =>
  and(eq(addresses.id, id), eq(addresses.userId, userId));

/** Makes `id` the default and takes the mark off the others. */
async function markDefault(tx: Tx, userId: number, id: number, now: Date) {
  await tx
    .update(addresses)
    .set({ isDefault: false, updatedAt: now })
    .where(
      and(
        eq(addresses.userId, userId),
        ne(addresses.id, id),
        eq(addresses.isDefault, true),
      ),
    );
  await tx
    .update(addresses)
    .set({ isDefault: true, updatedAt: now })
    .where(own(userId, id));
}

export function createAddress(
  userId: number,
  { isDefault, ...fields }: AddressInput,
  now: Date,
): Promise<AddressChange> {
  return withTransaction(async (tx) => {
    await lockUser(tx, userId);
    const existing = await lockAddresses(tx, userId);
    if (existing.length >= MAX_ADDRESSES) return { ok: false, reason: "full" };
    const [inserted] = await tx
      .insert(addresses)
      .values({
        ...fields,
        userId,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();
    if (!inserted) throw new Error("address insert returned no id");
    // The first address is the default one, asked for or not.
    if (isDefault || existing.length === 0) {
      await markDefault(tx, userId, inserted.id, now);
    }
    return { ok: true, id: inserted.id };
  });
}

/**
 * Changes an address. Leaving "mặc định" unticked on the default address
 * keeps it: the mark only moves when another address takes it.
 */
export function updateAddress(
  userId: number,
  id: number,
  { isDefault, ...fields }: AddressInput,
  now: Date,
): Promise<AddressChange> {
  return withTransaction(async (tx) => {
    await lockUser(tx, userId);
    const existing = await lockAddresses(tx, userId);
    if (!existing.some((row) => row.id === id)) return NOT_FOUND;
    await tx
      .update(addresses)
      .set({ ...fields, updatedAt: now })
      .where(own(userId, id));
    if (isDefault) await markDefault(tx, userId, id, now);
    return { ok: true, id };
  });
}

export function setDefaultAddress(
  userId: number,
  id: number,
  now: Date,
): Promise<AddressChange> {
  return withTransaction(async (tx) => {
    await lockUser(tx, userId);
    const existing = await lockAddresses(tx, userId);
    if (!existing.some((row) => row.id === id)) return NOT_FOUND;
    await markDefault(tx, userId, id, now);
    return { ok: true, id };
  });
}

/** After the default address goes, the newest one left takes its place. */
export function deleteAddress(
  userId: number,
  id: number,
  now: Date,
): Promise<AddressChange> {
  return withTransaction(async (tx) => {
    await lockUser(tx, userId);
    const existing = await lockAddresses(tx, userId);
    const target = existing.find((row) => row.id === id);
    if (!target) return NOT_FOUND;
    await tx.delete(addresses).where(own(userId, id));
    const next = existing.find((row) => row.id !== id);
    if (target.isDefault && next) await markDefault(tx, userId, next.id, now);
    return { ok: true, id };
  });
}
