import { z } from "zod";

import { emailSchema } from "./common";

/** Row id sent by the browser. */
export const idSchema = z
  .number({ error: "Sản phẩm không hợp lệ" })
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);

export const wishlistSchema = z.object({
  productId: idSchema,
  /** The state the customer wants, so a double click changes nothing. */
  wanted: z.boolean(),
  /** Page to come back to after signing in. */
  path: z.string().max(512).catch("/"),
});

export const stockSubscriptionSchema = z.object({
  variantId: z.coerce
    .number({ error: "Biến thể không hợp lệ" })
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER),
  email: emailSchema,
});
export type StockSubscriptionInput = z.infer<typeof stockSubscriptionSchema>;
