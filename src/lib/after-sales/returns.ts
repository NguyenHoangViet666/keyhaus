import "server-only";

import { randomBytes } from "node:crypto";

import { selectReturnedUnits } from "@/lib/data/after-sales";
import { isDuplicateKeyError } from "@/lib/db/retry";
import { returnItems, returnRequests } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { returnCode } from "@/lib/domain/order-code";
import {
  checkReturn,
  RETURN_REASON_LABELS,
  RETURN_REFUSAL_MESSAGES,
  returnableLines,
  returnRefusal,
  tooManyMessage,
  type ReturnRefusal,
} from "@/lib/domain/returns";
import { getEnv } from "@/lib/env";
import { returnRequestedEmail } from "@/lib/mail/return-templates";
import { queueMail } from "@/lib/mail/transport";
import type { OrderEffects } from "@/lib/orders/effects";
import { lockOwnOrder, ORDER_TX, selectItems } from "@/lib/orders/locks";
import type { ReturnRequestInput } from "@/lib/validation/after-sales";

export type RequestReturnResult =
  | { ok: true; code: string; effects: OrderEffects }
  | { ok: false; reason: "not_found" }
  | {
      ok: false;
      reason: ReturnRefusal | "nothing_chosen" | "unknown_line" | "too_many";
      message: string;
    };

/** A customer asks to return goods of an order of theirs (PLAN 6.9). */
export async function requestReturn(
  userId: number,
  input: ReturnRequestInput,
  now: Date,
): Promise<RequestReturnResult> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await withTransaction(
        (tx) => request(tx, userId, input, now),
        ORDER_TX,
      );
    } catch (error) {
      // Another request got the same random code: draw a new one.
      if (attempt < 2 && isDuplicateKeyError(error)) continue;
      throw error;
    }
  }
}

/**
 * The order stays locked from counting what is left until the new request is
 * written, so requests sent at the same time never add up to more units than
 * were bought.
 */
async function request(
  tx: Tx,
  userId: number,
  { code: orderCode, items: wanted, reason, note }: ReturnRequestInput,
  now: Date,
): Promise<RequestReturnResult> {
  const locked = await lockOwnOrder(tx, userId, orderCode);
  if (!locked) return { ok: false, reason: "not_found" };
  const { order, user } = locked;
  const refusal = returnRefusal(
    {
      status: order.status,
      deliveredAt: order.deliveredAt?.getTime() ?? null,
    },
    now.getTime(),
  );
  if (refusal) {
    return {
      ok: false,
      reason: refusal,
      message: RETURN_REFUSAL_MESSAGES[refusal],
    };
  }

  const bought = await selectItems(tx, order.id);
  const itemOf = (id: number) => {
    const item = bought.find((row) => row.id === id);
    if (!item) throw new Error(`order ${order.code} has no line ${id}`);
    return item;
  };
  const check = checkReturn(
    returnableLines(bought, await selectReturnedUnits(order.id, tx)),
    wanted,
  );
  if (!check.ok) {
    switch (check.problem) {
      case "nothing_chosen":
        return {
          ok: false,
          reason: "nothing_chosen",
          message: "Chọn số lượng cần trả cho ít nhất một sản phẩm.",
        };
      case "unknown_line":
        return {
          ok: false,
          reason: "unknown_line",
          message:
            "Có sản phẩm không thuộc đơn này. Tải lại trang rồi chọn lại.",
        };
      case "too_many":
        return {
          ok: false,
          reason: "too_many",
          message: tooManyMessage(itemOf(check.orderItemId), check.remaining),
        };
    }
  }

  const code = returnCode(now, randomBytes(5));
  const [inserted] = await tx
    .insert(returnRequests)
    .values({
      orderId: order.id,
      userId,
      code,
      reason,
      note,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();
  if (!inserted) throw new Error("return request insert returned no id");
  await tx.insert(returnItems).values(
    check.lines.map((line) => ({
      ...line,
      returnRequestId: inserted.id,
      createdAt: now,
      updatedAt: now,
    })),
  );
  const mail = returnRequestedEmail({
    code,
    orderCode: order.code,
    customerName: user.fullName,
    returnsUrl: new URL("/account/returns", getEnv().APP_URL).href,
    reason: RETURN_REASON_LABELS[reason],
    note,
    items: check.lines.map(({ orderItemId, quantity }) => {
      const { productName, variantName } = itemOf(orderItemId);
      return { productName, variantName, quantity };
    }),
  });
  const mailId = await queueMail({ to: user.email, ...mail }, tx);
  return { ok: true, code, effects: { productIds: [], mailIds: [mailId] } };
}
