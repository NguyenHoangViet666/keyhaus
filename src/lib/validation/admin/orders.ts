import { z } from "zod";

import { RETURN_CODE_PATTERN } from "@/lib/domain/order-code";
import { REJECTION_MAX } from "@/lib/domain/returns";

import { lineSchema, optionalNoteSchema } from "../common";
import { orderCodeSchema } from "../orders";
import { blankToNull, formAmount, formId, formText } from "./common";

/** Order and return steps of the admin (PLAN 6.5, 6.9). */

const trackingCode = lineSchema(
  "Nhập mã vận đơn",
  40,
  "Mã vận đơn tối đa 40 ký tự",
).pipe(
  z
    .string()
    .regex(/^[A-Za-z0-9._/-]+$/, "Mã vận đơn chỉ gồm chữ, số và dấu - . _ /"),
);

const carrier = blankToNull(
  lineSchema("Nhập đơn vị vận chuyển", 40, "Tối đa 40 ký tự"),
);

/** Fits `orders.cancelled_reason`. */
const cancelReason = optionalNoteSchema(255, "Lý do tối đa 255 ký tự");

export const moveOrderSchema = z.discriminatedUnion("to", [
  z.object({ code: orderCodeSchema, to: z.literal("confirmed") }),
  z.object({
    code: orderCodeSchema,
    to: z.literal("shipping"),
    trackingCode,
    carrier,
  }),
  z.object({ code: orderCodeSchema, to: z.literal("delivered") }),
  z.object({ code: orderCodeSchema, to: z.literal("completed") }),
  z.object({
    code: orderCodeSchema,
    to: z.literal("cancelled"),
    reason: cancelReason,
  }),
]);

export const changeTrackingSchema = z.object({
  code: orderCodeSchema,
  trackingCode,
  carrier,
});

export const markRefundedSchema = z.object({
  code: orderCodeSchema,
  paymentId: formId,
});

const returnCode = z.string().trim().toUpperCase().regex(RETURN_CODE_PATTERN);

export const moveReturnSchema = z.discriminatedUnion("to", [
  z.object({
    code: returnCode,
    to: z.literal("approved"),
    note: optionalNoteSchema(1000, "Tối đa 1.000 ký tự"),
  }),
  z.object({
    code: returnCode,
    to: z.literal("rejected"),
    reason: formText("lý do từ chối", REJECTION_MAX),
  }),
  z.object({ code: returnCode, to: z.literal("received") }),
  z.object({
    code: returnCode,
    to: z.literal("refunded"),
    // Whether 0 is right depends on the order, see moveReturn.
    amount: formAmount("số tiền hoàn", { min: 0, max: 4_000_000_000 }),
  }),
]);
