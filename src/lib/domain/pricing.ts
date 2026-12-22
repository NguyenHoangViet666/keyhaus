/**
 * Price of one variant at a moment in time (PLAN 6.1). Pure functions: the
 * storefront, the cart and (later) the order code all ask this file.
 *
 * Times are epoch milliseconds so the same values travel through the cache,
 * JSON and client components unchanged.
 *
 * TODO(phase-5): `computeOrderTotals` (PLAN 6.2) and the split of a line that
 * exceeds the flash-sale allowance join this file.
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
