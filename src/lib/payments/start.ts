import "server-only";

import { UNKNOWN_IP } from "@/lib/auth/request-info";
import type { PaymentProvider } from "@/lib/domain/enums";
import { getEnv } from "@/lib/env";

import { buildPaymentUrl, vnpayConfig } from "./vnpay";

/** One open payment attempt of an order. */
export type PaymentStart = {
  orderCode: string;
  txnRef: string;
  /** Whole VND. */
  amount: number;
  provider: PaymentProvider;
  expiresAt: Date;
};

/** Page of the result, also where VNPay sends the customer back to. */
export const resultPath = (orderCode: string): string =>
  `/checkout/result?code=${encodeURIComponent(orderCode)}`;

/** Where the customer pays: VNPay, or the mock page (PLAN 6.11). */
export function paymentPageUrl(
  payment: PaymentStart,
  { ip, now }: { ip: string; now: Date },
): string {
  const config = vnpayConfig();
  if (payment.provider === "mock" || !config) {
    return `/checkout/mock-vnpay?ref=${encodeURIComponent(payment.txnRef)}`;
  }
  return buildPaymentUrl(
    {
      txnRef: payment.txnRef,
      amount: payment.amount,
      orderInfo: `Thanh toan don hang ${payment.orderCode}`,
      // VNPay wants an address; behind an unknown proxy there is none.
      ipAddr: ip === UNKNOWN_IP ? "127.0.0.1" : ip,
      returnUrl: new URL(resultPath(payment.orderCode), getEnv().APP_URL).href,
      createdAt: now,
      expiresAt: payment.expiresAt,
    },
    config,
  );
}
