import "server-only";

import { and, asc, eq, inArray, type SQL } from "drizzle-orm";

import { hashToken } from "@/lib/auth/tokens";
import { selectFlashOffers } from "@/lib/data/product-cards";
import { db } from "@/lib/db/client";
import { cartItems, carts, products, variants } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import {
  checkAdd,
  checkChange,
  linesThatFit,
  MAX_CART_LINES,
  mergedQuantity,
  unitsToReorder,
} from "@/lib/domain/cart";
import { reorderProblem } from "@/lib/domain/orders";
import { resolveVariantPrice } from "@/lib/domain/pricing";

/**
 * Cart changes (PLAN 5.4, 6.10). Every function takes the owner, never a cart
 * id, so a request can only reach its own cart. No cookies here: the Server
 * Actions translate the browser into an owner.
 *
 * Lock order: the cart row first, then its lines. Changes to one cart wait
 * for each other, so two quick clicks never lose a unit.
 */

export type CartOwner = { userId: number } | { guestToken: string };

/** The cookie holds the token, the database only its hash (like sessions). */
const ownerColumns = (owner: CartOwner) =>
  "userId" in owner
    ? { userId: owner.userId, guestToken: null }
    : { userId: null, guestToken: hashToken(owner.guestToken) };

export function ownedBy(owner: CartOwner): SQL {
  const { userId, guestToken } = ownerColumns(owner);
  return userId !== null
    ? eq(carts.userId, userId)
    : eq(carts.guestToken, guestToken);
}

export type CartChange =
  | { ok: true }
  | { ok: false; reason: "not_found" | "refused"; message: string };

const NOT_ON_SALE: CartChange = {
  ok: false,
  reason: "not_found",
  message: "Sản phẩm này đã ngừng bán.",
};
const NOT_IN_CART: CartChange = {
  ok: false,
  reason: "not_found",
  message: "Sản phẩm này không còn trong giỏ.",
};
const refused = (message: string): CartChange => ({
  ok: false,
  reason: "refused",
  message,
});

// Two carts written at the same moment can deadlock on index gaps: try again.
const RETRY = { retries: 3 };

async function lockCart(tx: Tx, owner: CartOwner): Promise<number | null> {
  const [cart] = await tx
    .select({ id: carts.id })
    .from(carts)
    .where(ownedBy(owner))
    .for("update");
  return cart?.id ?? null;
}

/** Creates the cart if needed and locks it. */
async function openCart(tx: Tx, owner: CartOwner, now: Date): Promise<number> {
  await tx
    .insert(carts)
    .values({ ...ownerColumns(owner), createdAt: now, updatedAt: now })
    .onDuplicateKeyUpdate({ set: { updatedAt: now } });
  const id = await lockCart(tx, owner);
  if (id === null) throw new Error("the cart vanished after it was created");
  return id;
}

const touchCart = (tx: Tx, cartId: number, now: Date) =>
  tx.update(carts).set({ updatedAt: now }).where(eq(carts.id, cartId));

/**
 * Lines of a locked cart. `for update` also reads past the snapshot of the
 * transaction: what another request just committed is seen here.
 */
const lockLines = (tx: Tx, cartId: number) =>
  tx
    .select({
      variantId: cartItems.variantId,
      quantity: cartItems.quantity,
      priceSeen: cartItems.priceSeen,
    })
    .from(cartItems)
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.id))
    .for("update");

/** A variant with its price right now, or null when it is not on sale. */
async function findOnSale(tx: Tx, variantId: number, now: Date) {
  const [variant] = await tx
    .select({
      price: variants.price,
      compareAtPrice: variants.compareAtPrice,
      stock: variants.stock,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(
        eq(variants.id, variantId),
        eq(variants.isActive, true),
        eq(products.status, "active"),
      ),
    );
  if (!variant) return null;
  const offers = await selectFlashOffers([variantId], now, tx);
  const { unitPrice } = resolveVariantPrice(
    variant,
    offers.get(variantId),
    now.getTime(),
  );
  return { stock: variant.stock, unitPrice };
}

const lineOf = (cartId: number, variantId: number) =>
  and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId));

/** Adds units of a variant; all of them, or none with the reason why. */
export function addToCart(
  owner: CartOwner,
  input: { variantId: number; quantity: number },
  now: Date,
): Promise<CartChange> {
  const { variantId } = input;
  return withTransaction(async (tx) => {
    const variant = await findOnSale(tx, variantId, now);
    if (!variant) return NOT_ON_SALE;
    // Before the cart is created: a refusal must not leave an empty one.
    const alone = checkAdd(0, input.quantity, variant.stock);
    if (!alone.ok) return refused(alone.message);

    const cartId = await openCart(tx, owner, now);
    const lines = await lockLines(tx, cartId);
    const line = lines.find((item) => item.variantId === variantId);
    if (!line && lines.length >= MAX_CART_LINES) {
      return refused(
        `Giỏ đã có ${MAX_CART_LINES} sản phẩm khác nhau. Đặt đơn này trước, hoặc xóa bớt để thêm.`,
      );
    }
    const check = checkAdd(line?.quantity ?? 0, input.quantity, variant.stock);
    if (!check.ok) return refused(check.message);

    if (line) {
      await tx
        .update(cartItems)
        .set({
          quantity: check.quantity,
          // An older price stays: the cart still has to announce the change.
          priceSeen: line.priceSeen ?? variant.unitPrice,
          updatedAt: now,
        })
        .where(lineOf(cartId, variantId));
    } else {
      await tx.insert(cartItems).values({
        cartId,
        variantId,
        quantity: check.quantity,
        priceSeen: variant.unitPrice,
        createdAt: now,
        updatedAt: now,
      });
    }
    return { ok: true };
  }, RETRY);
}

export type ReorderResult = {
  /** Units that went into the cart. */
  added: number;
  /** One sentence per line that did not fit completely. */
  problems: string[];
};

/**
 * "Mua lại" (PLAN 9, Phase 6): puts the goods of an old order into the cart
 * as far as they are still sold and in stock, at today's price.
 */
export function addAgain(
  owner: CartOwner,
  items: ReadonlyArray<{
    variantId: number;
    productName: string;
    variantName: string;
    quantity: number;
  }>,
  now: Date,
): Promise<ReorderResult> {
  return withTransaction(async (tx) => {
    const cartId = await openCart(tx, owner, now);
    const inCart = new Map(
      (await lockLines(tx, cartId)).map((line) => [
        line.variantId,
        line.quantity,
      ]),
    );
    const result: ReorderResult = { added: 0, problems: [] };
    for (const item of items) {
      const { variantId, quantity: wanted } = item;
      const variant = await findOnSale(tx, variantId, now);
      const current = inCart.get(variantId) ?? 0;
      const cartFull = current === 0 && inCart.size >= MAX_CART_LINES;
      const stock = variant?.stock ?? 0;
      const added =
        variant && !cartFull ? unitsToReorder(current, wanted, stock) : 0;
      if (variant && added > 0) {
        const quantity = current + added;
        if (current > 0) {
          await tx
            .update(cartItems)
            .set({ quantity, updatedAt: now })
            .where(lineOf(cartId, variantId));
        } else {
          await tx.insert(cartItems).values({
            cartId,
            variantId,
            quantity,
            priceSeen: variant.unitPrice,
            createdAt: now,
            updatedAt: now,
          });
        }
        inCart.set(variantId, quantity);
        result.added += added;
      }
      const problem = reorderProblem(item, {
        onSale: variant !== null,
        stock,
        cartFull,
        wanted,
        added,
      });
      if (problem) result.problems.push(problem);
    }
    return result;
  }, RETRY);
}

/** Sets the quantity of a line, so sending it twice changes nothing. */
export function setCartQuantity(
  owner: CartOwner,
  input: { variantId: number; quantity: number },
  now: Date,
): Promise<CartChange> {
  const { variantId } = input;
  return withTransaction(async (tx) => {
    const cartId = await lockCart(tx, owner);
    if (cartId === null) return NOT_IN_CART;
    const lines = await lockLines(tx, cartId);
    const line = lines.find((item) => item.variantId === variantId);
    if (!line) return NOT_IN_CART;

    const variant = await findOnSale(tx, variantId, now);
    if (!variant) return NOT_ON_SALE;
    const check = checkChange(line.quantity, input.quantity, variant.stock);
    if (!check.ok) return refused(check.message);

    await tx
      .update(cartItems)
      .set({ quantity: check.quantity, updatedAt: now })
      .where(lineOf(cartId, variantId));
    await touchCart(tx, cartId, now);
    return { ok: true };
  }, RETRY);
}

/** Takes a line out. Removing it twice is fine. */
export function removeFromCart(
  owner: CartOwner,
  variantId: number,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const cartId = await lockCart(tx, owner);
    if (cartId === null) return;
    await tx.delete(cartItems).where(lineOf(cartId, variantId));
    await touchCart(tx, cartId, now);
  }, RETRY);
}

/** The customer has read "Giá đã thay đổi": the current price is the known one. */
export function acceptCartPrice(
  owner: CartOwner,
  variantId: number,
  now: Date,
): Promise<CartChange> {
  return withTransaction(async (tx) => {
    const cartId = await lockCart(tx, owner);
    if (cartId === null) return NOT_IN_CART;
    const variant = await findOnSale(tx, variantId, now);
    if (!variant) return NOT_ON_SALE;
    await tx
      .update(cartItems)
      .set({ priceSeen: variant.unitPrice, updatedAt: now })
      .where(lineOf(cartId, variantId));
    return { ok: true };
  }, RETRY);
}

/**
 * Moves a guest cart into the cart of the user who just signed in (PLAN 6.10).
 * A variant in both carts gets the sum, capped at `min(10, stock)`; other
 * lines move unchanged while there is room for them. What does not fit stays
 * in the guest cart; without leftovers that cart is deleted. All of it in one
 * transaction, so two sign-ins at once merge a line only once. Returns the
 * number of lines moved.
 */
export function mergeGuestCart(
  guestToken: string,
  userId: number,
  now: Date,
): Promise<number> {
  return withTransaction(async (tx) => {
    const guestCartId = await lockCart(tx, { guestToken });
    if (guestCartId === null) return 0;
    const guestLines = await lockLines(tx, guestCartId);
    let moved = 0;

    if (guestLines.length > 0) {
      const cartId = await openCart(tx, { userId }, now);
      const own = new Map(
        (await lockLines(tx, cartId)).map((line) => [line.variantId, line]),
      );
      const shared = guestLines.filter((line) => own.has(line.variantId));
      const stock = new Map(
        shared.length === 0
          ? []
          : (
              await tx
                .select({ id: variants.id, stock: variants.stock })
                .from(variants)
                .where(
                  inArray(
                    variants.id,
                    shared.map((line) => line.variantId),
                  ),
                )
            ).map((row) => [row.id, row.stock]),
      );
      for (const line of shared) {
        const { variantId } = line;
        await tx
          .update(cartItems)
          .set({
            quantity: mergedQuantity(
              own.get(variantId)?.quantity ?? 0,
              line.quantity,
              stock.get(variantId) ?? 0,
            ),
            // The guest cart is what this customer looked at last.
            priceSeen: line.priceSeen,
            updatedAt: now,
          })
          .where(lineOf(cartId, variantId));
      }
      const added = linesThatFit(
        guestLines.filter((line) => !own.has(line.variantId)),
        own.size,
      );
      if (added.length > 0) {
        await tx.insert(cartItems).values(
          added.map((line) => ({
            ...line,
            cartId,
            createdAt: now,
            updatedAt: now,
          })),
        );
      }
      const done = [...shared, ...added].map((line) => line.variantId);
      moved = done.length;
      if (moved > 0 && moved < guestLines.length) {
        await tx
          .delete(cartItems)
          .where(
            and(
              eq(cartItems.cartId, guestCartId),
              inArray(cartItems.variantId, done),
            ),
          );
      }
    }

    if (moved === guestLines.length) {
      await tx.delete(carts).where(eq(carts.id, guestCartId));
    } else {
      await touchCart(tx, guestCartId, now);
    }
    return moved;
  }, RETRY);
}

/** Throws a guest cart away, with everything in it. */
export async function dropGuestCart(guestToken: string): Promise<void> {
  await db.delete(carts).where(ownedBy({ guestToken }));
}
