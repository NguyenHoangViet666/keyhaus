import "server-only";

import { createHash } from "node:crypto";

import { quoteText } from "@/lib/domain/orders";
import type { OrderTotals } from "@/lib/domain/pricing";

export type ShipTo = {
  recipientName: string;
  phone: string;
  provinceCode: string;
  ward: string;
  street: string;
};

/**
 * Fingerprint of what the checkout page shows: goods, prices, discounts,
 * shipping, total and where it goes. The form sends it back; `placeOrder`
 * computes it again and refuses when they differ. It is a comparison, not a
 * secret: a made-up value only gets the order refused.
 */
export function quoteFingerprint(
  totals: OrderTotals,
  couponCode: string | null,
  to: ShipTo,
): string {
  const address = [
    to.recipientName,
    to.phone,
    to.provinceCode,
    to.ward,
    to.street,
  ];
  return createHash("sha256")
    .update(quoteText(totals, couponCode))
    .update(JSON.stringify(address))
    .digest("hex");
}
