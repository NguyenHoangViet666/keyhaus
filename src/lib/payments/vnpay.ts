import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { VN_TIME_ZONE } from "@/lib/domain/datetime";
import { getEnv } from "@/lib/env";

/**
 * VNPay 2.1.0 (PLAN 6.11): build the payment link and check what comes back.
 * Nothing here talks to VNPay or to the database, and the secret is passed
 * in, so the tests run with a fixed one.
 */

export type VnpayConfig = {
  tmnCode: string;
  hashSecret: string;
  url: string;
};

/** null when VNPay is not configured: the app then runs in mock mode. */
export function vnpayConfig(): VnpayConfig | null {
  const { VNPAY_TMN_CODE, VNPAY_HASH_SECRET, VNPAY_URL } = getEnv();
  return VNPAY_TMN_CODE && VNPAY_HASH_SECRET
    ? {
        tmnCode: VNPAY_TMN_CODE,
        hashSecret: VNPAY_HASH_SECRET,
        url: VNPAY_URL,
      }
    : null;
}

/**
 * `a=1&b=2` sorted by key, form-encoded (space is "+"). VNPay signs exactly
 * this text, on both sides.
 */
function canonicalQuery(params: ReadonlyMap<string, string>): string {
  const sorted = [...params].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return new URLSearchParams(sorted).toString();
}

const sign = (text: string, secret: string): string =>
  createHmac("sha512", secret).update(text, "utf8").digest("hex");

/** Compares in constant time, so a wrong guess tells nothing. */
function sameSignature(received: string, expected: string): boolean {
  const a = Buffer.from(received.toLowerCase(), "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: VN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** `yyyyMMddHHmmss` in Vietnam time. */
export const vnpayDate = (date: Date): string =>
  clock.format(date).replace(/\D/g, "");

export type PaymentRequest = {
  txnRef: string;
  /** Whole VND. */
  amount: number;
  /** Shown by VNPay: no accents, no special characters. */
  orderInfo: string;
  ipAddr: string;
  returnUrl: string;
  createdAt: Date;
  /** When VNPay stops accepting the payment. */
  expiresAt: Date;
};

/** Link to VNPay's payment page. */
export function buildPaymentUrl(
  request: PaymentRequest,
  config: VnpayConfig,
): string {
  const query = canonicalQuery(
    new Map([
      ["vnp_Version", "2.1.0"],
      ["vnp_Command", "pay"],
      ["vnp_TmnCode", config.tmnCode],
      ["vnp_Amount", String(request.amount * 100)],
      ["vnp_CurrCode", "VND"],
      ["vnp_TxnRef", request.txnRef],
      ["vnp_OrderInfo", request.orderInfo],
      ["vnp_OrderType", "other"],
      ["vnp_Locale", "vn"],
      ["vnp_ReturnUrl", request.returnUrl],
      ["vnp_IpAddr", request.ipAddr],
      ["vnp_CreateDate", vnpayDate(request.createdAt)],
      ["vnp_ExpireDate", vnpayDate(request.expiresAt)],
    ]),
  );
  return `${config.url}?${query}&vnp_SecureHash=${sign(query, config.hashSecret)}`;
}

export type VnpayAnswer =
  | { valid: false }
  | {
      valid: true;
      success: boolean;
      txnRef: string;
      /** Whole VND; null when VNPay sent something that is not one. */
      amount: number | null;
      /** What is worth keeping. No card or bank account details (PLAN 13). */
      summary: Record<string, string>;
    };

const KEPT_FIELDS = [
  "vnp_ResponseCode",
  "vnp_TransactionStatus",
  "vnp_TransactionNo",
  "vnp_BankCode",
  "vnp_PayDate",
];

/**
 * Checks the signature of the return link or of an IPN call. Only believe the
 * other fields when `valid` is true: they come from the address bar.
 */
export function verifyReturn(
  query: URLSearchParams,
  config: Pick<VnpayConfig, "hashSecret">,
): VnpayAnswer {
  const signed = new Map<string, string>();
  let signature = "";
  for (const [key, value] of query) {
    // Our own `code` travels in the return link and is not signed.
    if (!key.startsWith("vnp_") || key === "vnp_SecureHashType") continue;
    if (key === "vnp_SecureHash") {
      signature = value;
      continue;
    }
    // Sent twice: which one was signed? Trust neither.
    if (signed.has(key)) return { valid: false };
    signed.set(key, value);
  }
  const expected = sign(canonicalQuery(signed), config.hashSecret);
  if (!sameSignature(signature, expected)) return { valid: false };

  const rawAmount = signed.get("vnp_Amount") ?? "";
  const amount = /^\d{1,15}$/.test(rawAmount) ? Number(rawAmount) / 100 : NaN;
  return {
    valid: true,
    success:
      signed.get("vnp_ResponseCode") === "00" &&
      (signed.get("vnp_TransactionStatus") ?? "00") === "00",
    txnRef: signed.get("vnp_TxnRef") ?? "",
    amount: Number.isSafeInteger(amount) ? amount : null,
    summary: Object.fromEntries(
      KEPT_FIELDS.flatMap((key) => {
        const value = signed.get(key);
        return value === undefined ? [] : [[key, value.slice(0, 64)]];
      }),
    ),
  };
}
