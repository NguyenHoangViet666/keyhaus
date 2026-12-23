import "server-only";

import { and, asc, eq, inArray, type SQL } from "drizzle-orm";

import { orderItems, orders, users, variants } from "@/lib/db/schema";
import type { Tx, WithTransactionOptions } from "@/lib/db/tx";

/**
 * Every transaction that touches an order takes its locks in this order, so
 * two of them never wait for each other in a circle (PLAN 6.7):
 *
 *   user -> cart -> order -> payments -> variants by id -> flash-sale items
 *   by id -> coupon
 *
 * The user row comes first: one customer's orders, points and coupon uses
 * change one after the other, whatever the number of tabs.
 *
 * READ COMMITTED: once a lock is held, plain reads see what the transaction
 * that held it before has just written, not an older snapshot.
 */
export const ORDER_TX: WithTransactionOptions = {
  config: { isolationLevel: "read committed" },
};

export async function lockUser(tx: Tx, userId: number) {
  const [user] = await tx
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      pointsBalance: users.pointsBalance,
    })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) throw new Error(`user ${userId} does not exist`);
  return user;
}
export type LockedUser = Awaited<ReturnType<typeof lockUser>>;

export type OrderRow = typeof orders.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;

export type LockedOrder = { order: OrderRow; user: LockedUser };

async function lockOrderWhere(
  tx: Tx,
  where: SQL | undefined,
): Promise<LockedOrder | null> {
  const [found] = await tx
    .select({ id: orders.id, userId: orders.userId })
    .from(orders)
    .where(where);
  if (!found) return null;
  const user = await lockUser(tx, found.userId);
  const [order] = await tx
    .select()
    .from(orders)
    .where(eq(orders.id, found.id))
    .for("update");
  return order ? { order, user } : null;
}

export const lockOrder = (tx: Tx, orderId: number) =>
  lockOrderWhere(tx, eq(orders.id, orderId));

/** Only finds the customer's own order (PLAN 13). */
export const lockOwnOrder = (tx: Tx, userId: number, code: string) =>
  lockOrderWhere(tx, and(eq(orders.userId, userId), eq(orders.code, code)));

export const selectItems = (tx: Tx, orderId: number): Promise<OrderItemRow[]> =>
  tx
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId))
    .orderBy(asc(orderItems.id));

/** Locks the variants, lowest id first. */
export const lockVariants = (tx: Tx, ids: ReadonlyArray<number>) =>
  tx
    .select()
    .from(variants)
    .where(inArray(variants.id, [...ids]))
    .orderBy(asc(variants.id))
    .for("update");
