import "server-only";

import { randomUUID } from "node:crypto";

import { maxUsablePoints } from "@/lib/domain/points";
import { getEnv } from "@/lib/env";
import { quoteFingerprint } from "@/lib/orders/quote";

import { listAddresses } from "./addresses";
import { readCartTotals } from "./cart";
import type { CheckoutView } from "./checkout-types";

/**
 * Reading the checkout (PLAN 8.1). Same cart read and same totals function
 * as the cart page and the order itself (PLAN 6.2). null: the cart is empty.
 */
export async function readCheckout(
  user: { id: number; pointsBalance: number },
  choice: {
    /** Chosen earlier; ignored when it is not one of the user's addresses. */
    addressId: number | null;
    points: number;
    couponCode: string | null;
  },
  now: Date,
): Promise<CheckoutView | null> {
  const addresses = await listAddresses(user.id);
  // The default address comes first.
  const address =
    addresses.find((row) => row.id === choice.addressId) ??
    addresses[0] ??
    null;

  const read = await readCartTotals(
    { userId: user.id },
    {
      couponCode: choice.couponCode,
      now,
      points: { requested: choice.points, balance: user.pointsBalance },
      route: address && {
        provinceCode: address.provinceCode,
        warehouseProvinceCode: getEnv().WAREHOUSE_PROVINCE_CODE,
      },
    },
  );
  if (!read) return null;

  const { cart, totals } = read;
  const adjusted = totals.warnings.find(
    (warning) => warning.code === "points_adjusted",
  );
  return {
    idempotencyKey: randomUUID(),
    quote:
      address && cart.blockedLines === 0
        ? quoteFingerprint(totals, choice.couponCode, address)
        : null,
    addresses,
    addressId: address?.id ?? null,
    cart,
    points: {
      balance: user.pointsBalance,
      max: maxUsablePoints(user.pointsBalance, totals.afterCoupon),
      used: totals.pointsUsed,
      problem: adjusted?.message ?? null,
    },
    pointsDiscount: totals.pointsDiscount,
  };
}
