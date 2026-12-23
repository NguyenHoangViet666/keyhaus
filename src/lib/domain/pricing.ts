import {
  checkCoupon,
  couponDiscount as discountOf,
  couponEligibleSubtotal,
  type CouponRejection,
  type CouponTerms,
} from "./coupon";
import { earnedPoints, pointsToVnd, resolvePointsUse } from "./points";
import {
  baseShippingFee,
  isFreeShippingAmount,
  type ShippingRoute,
} from "./shipping";

/**
 * Price of a variant at a moment in time (PLAN 6.1) and the totals of an
 * order (PLAN 6.2). Pure functions: the storefront, the cart, the checkout
 * and the order code all ask this file.
 *
 * Times are epoch milliseconds so the same values travel through the cache,
 * JSON and client components unchanged.
 */

/** A variant's place in a flash sale, whatever its state. */
export type FlashOffer = {
  flashSaleItemId: number;
  salePrice: number;
  quota: number;
  sold: number;
  startsAt: number;
  endsAt: number;
};

export type PricedVariant = {
  price: number;
  compareAtPrice: number | null;
};

export type ResolvedPrice = {
  /** What the customer pays for one unit. */
  unitPrice: number;
  /** Struck-through price, or null when there is nothing to strike. */
  originalPrice: number | null;
  /** Set when the flash-sale price applies. */
  flashSaleItemId: number | null;
};

export type SalePhase = "upcoming" | "running" | "ended";

/** `starts_at <= now < ends_at` means running (PLAN 6.1). */
export function salePhase(
  window: { startsAt: number; endsAt: number },
  now: number,
): SalePhase {
  if (now < window.startsAt) return "upcoming";
  return now < window.endsAt ? "running" : "ended";
}

/** Units still sold at the flash-sale price. */
export function flashUnitsLeft(offer: { quota: number; sold: number }): number {
  return Math.max(0, offer.quota - offer.sold);
}

/** Whether the flash-sale price applies right now: running, with units left. */
export function isFlashOfferLive(offer: FlashOffer, now: number): boolean {
  return salePhase(offer, now) === "running" && flashUnitsLeft(offer) > 0;
}

/**
 * PLAN 6.1: the flash-sale price wins while the sale runs and has units left,
 * otherwise `variants.price`. During a flash sale the struck-through price is
 * the normal price; outside of it, `compare_at_price`.
 */
export function resolveVariantPrice(
  variant: PricedVariant,
  offer: FlashOffer | null | undefined,
  now: number,
): ResolvedPrice {
  if (offer && isFlashOfferLive(offer, now)) {
    return {
      unitPrice: offer.salePrice,
      originalPrice: variant.price > offer.salePrice ? variant.price : null,
      flashSaleItemId: offer.flashSaleItemId,
    };
  }
  const compareAt = variant.compareAtPrice;
  return {
    unitPrice: variant.price,
    originalPrice:
      compareAt !== null && compareAt > variant.price ? compareAt : null,
    flashSaleItemId: null,
  };
}

export type CardPrice = {
  price: number;
  compareAtPrice: number | null;
  /** True when other variants cost more: the card says "Từ …". */
  from: boolean;
};

/**
 * One price for a product card: the cheapest variant, with that variant's own
 * struck-through price. Among equally cheap variants the one with a real
 * discount is shown.
 */
export function cardPrice(
  resolved: ReadonlyArray<ResolvedPrice>,
): CardPrice | null {
  let best: ResolvedPrice | null = null;
  let highest = 0;
  for (const item of resolved) {
    highest = Math.max(highest, item.unitPrice);
    if (
      best === null ||
      item.unitPrice < best.unitPrice ||
      (item.unitPrice === best.unitPrice &&
        (item.originalPrice ?? 0) > (best.originalPrice ?? 0))
    ) {
      best = item;
    }
  }
  if (best === null) return null;
  return {
    price: best.unitPrice,
    compareAtPrice: best.originalPrice,
    from: highest > best.unitPrice,
  };
}

export type CardFlashPrice = CardPrice & { startsAt: number; endsAt: number };

/**
 * Both faces of a product card: the everyday price, and the price during the
 * next (or current) flash sale when that sale changes what the card shows.
 * The page is cached, so the browser picks the face from its own clock.
 */
export function cardPrices(
  variants: ReadonlyArray<PricedVariant & { offer: FlashOffer | null }>,
  now: number,
): { regular: CardPrice; flash: CardFlashPrice | null } | null {
  const regular = cardPrice(
    variants.map((variant) => resolveVariantPrice(variant, null, now)),
  );
  if (!regular) return null;

  const offers = variants
    .flatMap((variant) => (variant.offer ? [variant.offer] : []))
    .filter(
      (offer) => salePhase(offer, now) !== "ended" && flashUnitsLeft(offer) > 0,
    )
    .sort((a, b) => a.startsAt - b.startsAt);
  const next = offers[0];
  if (!next) return { regular, flash: null };

  const during = Math.max(now, next.startsAt);
  const flash = cardPrice(
    variants.map((variant) =>
      resolveVariantPrice(variant, variant.offer, during),
    ),
  );
  if (!flash || flash.price >= regular.price) return { regular, flash: null };
  return {
    regular,
    flash: { ...flash, startsAt: next.startsAt, endsAt: next.endsAt },
  };
}

// Order totals (PLAN 6.2) ---------------------------------------------------

/** Units of one variant an order gets at the flash-sale price (PLAN 6.1). */
export const FLASH_UNITS_PER_ORDER = 2;

export type OrderItemInput = PricedVariant & {
  variantId: number;
  quantity: number;
  weightG: number;
  offer: FlashOffer | null;
};

/** One future `order_items` row. */
export type PricedLine = ResolvedPrice & {
  variantId: number;
  /** `variants.price` at this moment. */
  regularPrice: number;
  quantity: number;
  lineTotal: number;
};

/**
 * Prices the units of one variant. At most `min(quota - sold, 2)` units get
 * the flash-sale price; the rest is a second line at the normal price.
 */
export function priceItem(item: OrderItemInput, now: number): PricedLine[] {
  const { variantId, quantity, offer } = item;
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new RangeError(`Expected a quantity of 1 or more, got ${quantity}`);
  }
  const line = (price: ResolvedPrice, units: number): PricedLine => ({
    ...price,
    variantId,
    regularPrice: item.price,
    quantity: units,
    lineTotal: price.unitPrice * units,
  });
  const flashUnits =
    offer && isFlashOfferLive(offer, now)
      ? Math.min(quantity, flashUnitsLeft(offer), FLASH_UNITS_PER_ORDER)
      : 0;
  const lines: PricedLine[] = [];
  if (flashUnits > 0) {
    lines.push(line(resolveVariantPrice(item, offer, now), flashUnits));
  }
  if (quantity > flashUnits) {
    lines.push(
      line(resolveVariantPrice(item, null, now), quantity - flashUnits),
    );
  }
  return lines;
}

export type OrderTotalsInput = {
  /** One entry per variant. */
  items: ReadonlyArray<OrderItemInput>;
  now: number;
  /** The code the customer entered; `terms` is null when it does not exist. */
  coupon?: { terms: CouponTerms | null; usedByUser: number } | null;
  points?: { requested: number; balance: number } | null;
  /** Leave out while no address is chosen. */
  route?: ShippingRoute | null;
};

export type OrderWarning =
  | {
      code: "flash_sale_split";
      variantId: number;
      flashUnits: number;
      regularUnits: number;
    }
  | { code: "coupon_rejected"; reason: CouponRejection; message: string }
  /** A free-shipping coupon on an order that ships free anyway. */
  | { code: "coupon_not_needed"; message: string }
  | { code: "points_adjusted"; message: string };

export type OrderTotals = {
  lines: PricedLine[];
  subtotal: number;
  /**
   * Whether the order uses the coupon, and uses it up. A free-shipping one
   * discounts 0 here, and is saved for later when it would change nothing.
   */
  couponApplied: boolean;
  couponDiscount: number;
  afterCoupon: number;
  pointsUsed: number;
  pointsDiscount: number;
  /** null: not known until an address is chosen, and not in `total`. */
  shippingFee: number | null;
  total: number;
  pointsEarned: number;
  warnings: OrderWarning[];
};

/**
 * Everything an order costs (PLAN 6.2). The cart, the checkout and the order
 * placement call this same function with data they read themselves; a number
 * from the browser never gets in. A coupon or points that cannot be used are
 * left out of the totals and explained in `warnings`.
 */
export function computeOrderTotals(input: OrderTotalsInput): OrderTotals {
  const { items, now } = input;
  // Two entries of one variant would get the flash-sale allowance twice.
  if (new Set(items.map((item) => item.variantId)).size !== items.length) {
    throw new Error("computeOrderTotals: a variant is listed twice");
  }
  const warnings: OrderWarning[] = [];

  const lines = items.flatMap((item) => {
    const priced = priceItem(item, now);
    const [flash, regular] = priced;
    if (flash && regular) {
      warnings.push({
        code: "flash_sale_split",
        variantId: item.variantId,
        flashUnits: flash.quantity,
        regularUnits: regular.quantity,
      });
    }
    return priced;
  });
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);

  let couponApplied = false;
  let couponDiscount = 0;
  let couponFreeShipping = false;
  if (input.coupon) {
    const { terms, usedByUser } = input.coupon;
    const eligibleSubtotal = terms ? couponEligibleSubtotal(terms, lines) : 0;
    const check = checkCoupon(terms, {
      now,
      usedByUser,
      eligibleSubtotal,
      excludedSubtotal: subtotal - eligibleSubtotal,
    });
    if (!check.ok) {
      const { reason, message } = check;
      warnings.push({ code: "coupon_rejected", reason, message });
    } else if (
      terms?.type === "free_shipping" &&
      isFreeShippingAmount(subtotal)
    ) {
      warnings.push({
        code: "coupon_not_needed",
        message: "Đơn đã được miễn phí giao hàng nên chưa cần dùng mã này",
      });
    } else if (terms) {
      couponApplied = true;
      couponDiscount = discountOf(terms, eligibleSubtotal);
      couponFreeShipping = terms.type === "free_shipping";
    }
  }
  const afterCoupon = subtotal - couponDiscount;

  const { points: pointsUsed, problem } = resolvePointsUse(
    input.points?.requested ?? 0,
    { balance: input.points?.balance ?? 0, afterCoupon },
  );
  if (problem) warnings.push({ code: "points_adjusted", message: problem });
  const pointsDiscount = pointsToVnd(pointsUsed);

  const weightG = items.reduce(
    (sum, item) => sum + item.weightG * item.quantity,
    0,
  );
  let shippingFee: number | null = null;
  if (couponFreeShipping || isFreeShippingAmount(afterCoupon)) shippingFee = 0;
  else if (input.route) shippingFee = baseShippingFee(input.route, weightG);

  return {
    lines,
    subtotal,
    couponApplied,
    couponDiscount,
    afterCoupon,
    pointsUsed,
    pointsDiscount,
    shippingFee,
    total: afterCoupon - pointsDiscount + (shippingFee ?? 0),
    pointsEarned: earnedPoints(afterCoupon, pointsDiscount),
    warnings,
  };
}
