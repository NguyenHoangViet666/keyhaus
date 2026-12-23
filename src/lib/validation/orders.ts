import { z } from "zod";

import { PAYMENT_METHODS } from "@/lib/domain/enums";
import { ORDER_CODE_PATTERN } from "@/lib/domain/order-code";
import {
  CUSTOMER_CANCEL_REASONS,
  type CustomerCancelReason,
} from "@/lib/domain/order-status";

import { idSchema } from "./shop";

/**
 * What the browser may send about an order. Never a price, a total or a
 * number of points to earn: those are computed on the server (PLAN 6.2).
 */

export const orderCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ORDER_CODE_PATTERN);

/** `KH261219-7XQ4M-2` */
export const txnRefSchema = z
  .string()
  .regex(/^KH\d{6}-[2-9A-HJ-NP-Z]{5}-\d{1,4}$/);

const pointsSchema = z.number().int().min(0).max(1_000_000_000);

/** The address and the points picked on the checkout page. */
export const checkoutChoiceSchema = z.object({
  addressId: idSchema.optional(),
  points: pointsSchema.optional(),
});

const formNumber = z
  .string()
  .regex(/^\d{1,15}$/)
  .transform(Number);

export const placeOrderSchema = z.object({
  idempotencyKey: z.uuid(),
  quote: z.string().regex(/^[0-9a-f]{64}$/),
  addressId: formNumber.pipe(idSchema),
  points: formNumber.pipe(pointsSchema),
  paymentMethod: z.enum(PAYMENT_METHODS, {
    error: "Chọn cách thanh toán",
  }),
  note: z
    .string()
    .optional()
    .transform((value) => (value ?? "").replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(500, "Ghi chú tối đa 500 ký tự"))
    .transform((value) => (value === "" ? null : value)),
});

const CANCEL_REASONS = Object.keys(
  CUSTOMER_CANCEL_REASONS,
) as CustomerCancelReason[];

export const cancelOrderSchema = z.object({
  code: orderCodeSchema,
  reason: z.enum(CANCEL_REASONS, { error: "Chọn lý do hủy đơn" }),
});

export const orderCodeFormSchema = z.object({ code: orderCodeSchema });

export const mockPaymentSchema = z.object({
  ref: txnRefSchema,
  outcome: z.enum(["success", "failure"]),
});
