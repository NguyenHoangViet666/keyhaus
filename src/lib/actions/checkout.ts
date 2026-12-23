"use server";

import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/dal";
import { currentRequestMeta } from "@/lib/auth/session-cookie";
import { clearCouponCookie, readCouponCode } from "@/lib/cart/cookies";
import {
  clearCheckoutChoice,
  readCheckoutChoice,
  setCheckoutChoice,
} from "@/lib/checkout/cookies";
import { placeOrder } from "@/lib/orders/placement";
import { publishFromAction } from "@/lib/orders/publish";
import {
  findMockPayment,
  settlePayment,
  startPayment,
} from "@/lib/orders/settlement";
import { paymentPageUrl, resultPath } from "@/lib/payments/start";
import { vnpayConfig } from "@/lib/payments/vnpay";
import { fieldErrorsOf } from "@/lib/validation/common";
import {
  checkoutChoiceSchema,
  mockPaymentSchema,
  orderCodeFormSchema,
  placeOrderSchema,
} from "@/lib/validation/orders";

import {
  fail,
  INVALID_INPUT,
  type ActionResult,
  type FormState,
} from "./types";

/**
 * Checkout actions (PLAN 6.2, 6.7, 6.11). The browser sends which address,
 * how many points and a fingerprint of the page it showed; every amount is
 * computed again inside the order transaction.
 */

/** Remembers the address or the points and brings the new totals back. */
export async function chooseCheckoutAction(input: {
  addressId?: number;
  points?: number;
}): Promise<ActionResult> {
  const parsed = checkoutChoiceSchema.safeParse(input);
  if (!parsed.success) return fail("Địa chỉ hoặc số điểm không hợp lệ.");
  await requireUser("/checkout");
  const current = await readCheckoutChoice();
  await setCheckoutChoice({
    addressId: parsed.data.addressId ?? current.addressId,
    points: parsed.data.points ?? current.points,
  });
  refresh();
  return { ok: true, data: undefined };
}

export async function placeOrderAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : undefined;
  };
  const values = {
    paymentMethod: text("paymentMethod")?.slice(0, 20) ?? "",
    note: text("note")?.slice(0, 1000) ?? "",
  };
  const parsed = placeOrderSchema.safeParse({
    idempotencyKey: text("idempotencyKey"),
    quote: text("quote"),
    addressId: text("addressId"),
    points: text("points"),
    paymentMethod: text("paymentMethod"),
    note: text("note"),
  });
  if (!parsed.success) {
    return fail(INVALID_INPUT, {
      fieldErrors: fieldErrorsOf(parsed.error),
      values,
    });
  }

  const user = await requireUser("/checkout");
  const now = new Date();
  const result = await placeOrder(
    {
      ...parsed.data,
      userId: user.id,
      couponCode: await readCouponCode(),
    },
    now,
  );
  if (!result.ok) {
    // Show the stock, prices and totals the refusal is about.
    refresh();
    return fail(result.message, { values });
  }

  const { order } = result;
  if (!result.repeated) {
    publishFromAction(result.effects);
    await clearCouponCookie();
    await clearCheckoutChoice();
  }
  if (!order.payment) redirect(resultPath(order.code));
  const { ip } = await currentRequestMeta();
  redirect(paymentPageUrl(order.payment, { ip, now }));
}

/** "Thanh toán lại" on an order that still waits for its money. */
export async function retryPaymentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = orderCodeFormSchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return fail("Mã đơn không hợp lệ.");
  const { code } = parsed.data;
  const user = await requireUser(`/account/orders/${code}`);
  const now = new Date();
  const result = await startPayment(user.id, code, now);
  if (!result.ok) {
    if (result.reason === "not_found") notFound();
    publishFromAction(result.effects);
    refresh();
    return fail(
      result.reason === "expired"
        ? "Đơn đã quá hạn thanh toán nên bị hủy. Bấm Mua lại để đặt đơn mới."
        : "Đơn này không còn chờ thanh toán.",
    );
  }
  const { ip } = await currentRequestMeta();
  redirect(paymentPageUrl(result.payment, { ip, now }));
}

/**
 * The two buttons of the mock payment page. Exists only while VNPay is not
 * configured, and only for the customer's own order that still waits.
 */
export async function mockPaymentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  if (vnpayConfig()) notFound();
  const parsed = mockPaymentSchema.safeParse({
    ref: formData.get("ref"),
    outcome: formData.get("outcome"),
  });
  if (!parsed.success) notFound();
  const { ref, outcome } = parsed.data;
  const user = await requireUser(
    `/checkout/mock-vnpay?ref=${encodeURIComponent(ref)}`,
  );
  const now = new Date();
  const payment = await findMockPayment(user.id, ref, now);
  if (!payment) {
    return fail(
      "Giao dịch này đã kết thúc hoặc quá hạn. Mở lại đơn hàng để xem.",
    );
  }
  const success = outcome === "success";
  const { effects } = await settlePayment(
    {
      txnRef: ref,
      provider: "mock",
      amount: payment.amount,
      success,
      summary: { mock: outcome },
    },
    now,
  );
  publishFromAction(effects);
  redirect(resultPath(payment.orderCode));
}
