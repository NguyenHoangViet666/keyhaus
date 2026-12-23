import "server-only";

/**
 * What still has to happen once an order transaction is committed. Services
 * collect it, the caller carries it out: a Server Action, a page or a script
 * each have their own way (see publish.ts and scripts/jobs.ts).
 */
export type OrderEffects = {
  /** Products whose stock or flash-sale units changed: refresh their pages. */
  productIds: number[];
  /** Outbox rows written in the transaction, not sent yet. */
  mailIds: number[];
};

export const NO_EFFECTS: OrderEffects = { productIds: [], mailIds: [] };

export const mergeEffects = (
  a: OrderEffects,
  b: OrderEffects,
): OrderEffects => ({
  productIds: [...new Set([...a.productIds, ...b.productIds])],
  mailIds: [...a.mailIds, ...b.mailIds],
});
