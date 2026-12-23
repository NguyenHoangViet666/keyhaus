import "server-only";

import { revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";

import { productTag } from "@/lib/data/cache-tags";
import { deliverAfterResponse } from "@/lib/mail/after-response";
import { deliverMails } from "@/lib/mail/transport";

import type { OrderEffects } from "./effects";

/** In a Server Action: the next page already shows the new stock. */
export function publishFromAction({ productIds, mailIds }: OrderEffects): void {
  for (const id of productIds) updateTag(productTag(id));
  deliverAfterResponse(mailIds);
}

/**
 * Anywhere else. A page that finds an overdue order cancels it while it
 * renders, where tags cannot be touched, so this waits for the response.
 */
export function publishAfterResponse(effects: OrderEffects): void {
  const { productIds, mailIds } = effects;
  if (productIds.length === 0 && mailIds.length === 0) return;
  after(async () => {
    for (const id of productIds) revalidateTag(productTag(id), { expire: 0 });
    await deliverMails(mailIds);
  });
}
