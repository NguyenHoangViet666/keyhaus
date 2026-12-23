"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/dal";
import { addAgain, type ReorderResult } from "@/lib/cart/service";
import { listGoods } from "@/lib/data/orders";
import { cancelOwnOrder } from "@/lib/orders/cancellation";
import { publishFromAction } from "@/lib/orders/publish";
import { fieldErrorsOf } from "@/lib/validation/common";
import {
  cancelOrderSchema,
  orderCodeFormSchema,
} from "@/lib/validation/orders";

import {
  fail,
  INVALID_INPUT,
  type ActionResult,
  type FormState,
} from "./types";

/** What a customer does with an order of theirs (PLAN 6.5, 8.2). */

export async function cancelOrderAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = cancelOrderSchema.safeParse({
    code: formData.get("code"),
    reason: formData.get("reason") ?? undefined,
  });
  if (!parsed.success) {
    return fail(INVALID_INPUT, { fieldErrors: fieldErrorsOf(parsed.error) });
  }
  const { code, reason } = parsed.data;
  const user = await requireUser(`/account/orders/${code}`);
  const result = await cancelOwnOrder(user.id, code, reason, new Date());
  if (!result.ok && result.reason === "not_found") notFound();
  if (result.ok) publishFromAction(result.effects);
  refresh();
  if (!result.ok) {
    return fail(
      result.reason === "already_cancelled"
        ? "Đơn này đã được hủy trước đó."
        : "Shop đã xác nhận đơn nên không tự hủy được nữa.",
    );
  }
  return { ok: true, data: undefined, message: `Đã hủy đơn ${code}.` };
}

/** "Mua lại": what is still sold goes into the cart, the rest is named. */
export async function reorderAction(input: {
  code: string;
}): Promise<ActionResult<ReorderResult>> {
  const parsed = orderCodeFormSchema.safeParse(input);
  if (!parsed.success) return fail("Mã đơn không hợp lệ.");
  const { code } = parsed.data;
  const user = await requireUser(`/account/orders/${code}`);
  const goods = await listGoods(user.id, code);
  if (!goods) notFound();
  const result = await addAgain({ userId: user.id }, goods, new Date());
  refresh();
  return { ok: true, data: result };
}
