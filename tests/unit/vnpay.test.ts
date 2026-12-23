import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  buildPaymentUrl,
  verifyReturn,
  vnpayDate,
  type VnpayConfig,
} from "@/lib/payments/vnpay";

// PLAN 12.1: fixed sample data. The signatures below were computed with
// `openssl dgst -sha512 -hmac`, not with the code under test.

const CONFIG: VnpayConfig = {
  tmnCode: "KEYHAUS1",
  hashSecret: "KEYHAUSTESTSECRET0123456789ABCDEF",
  url: "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
};

const REQUEST = {
  txnRef: "KH261223-7XQ4M-1",
  amount: 2_450_000,
  orderInfo: "Thanh toan don hang KH261223-7XQ4M",
  ipAddr: "203.0.113.10",
  returnUrl: "http://localhost:3000/checkout/result?code=KH261223-7XQ4M",
  createdAt: new Date("2026-12-23T13:05:00Z"),
  expiresAt: new Date("2026-12-23T13:20:00Z"),
};
const REQUEST_SIGNATURE =
  "2772c8bc30ebafd6e9e71952443bb6117710953221a8137222d69e94d94a9519ce95c84ad8e5722a215dc88a320eecb0e69c6b63a7eb17d9265aafa2cc7705e1";

const ANSWER = {
  vnp_Amount: "245000000",
  vnp_BankCode: "NCB",
  vnp_BankTranNo: "VNP14226112",
  vnp_CardType: "ATM",
  vnp_OrderInfo: "Thanh toan don hang KH261223-7XQ4M",
  vnp_PayDate: "20261223200812",
  vnp_ResponseCode: "00",
  vnp_TmnCode: "KEYHAUS1",
  vnp_TransactionNo: "14226112",
  vnp_TransactionStatus: "00",
  vnp_TxnRef: "KH261223-7XQ4M-1",
};
const ANSWER_SIGNATURE =
  "b31d4b0a9b2985e56b9ca3fcbc226d26d1530bf2496ad6030dc1bf8e1b55facf9290720917b9167e27bc83788a5126ac77dc24a2b1a00f5e432507da6e18cc99";

const answer = (
  over: Record<string, string> = {},
  signature = ANSWER_SIGNATURE,
) => new URLSearchParams({ ...ANSWER, ...over, vnp_SecureHash: signature });

/** Signs like VNPay does, for the variations below. */
const resigned = (over: Record<string, string>) => {
  const fields = Object.entries({ ...ANSWER, ...over }).sort(([a], [b]) =>
    a < b ? -1 : 1,
  );
  const signature = createHmac("sha512", CONFIG.hashSecret)
    .update(new URLSearchParams(fields).toString())
    .digest("hex");
  return answer(over, signature);
};

describe("buildPaymentUrl", () => {
  it("signs the sorted, encoded parameters", () => {
    const url = new URL(buildPaymentUrl(REQUEST, CONFIG));
    expect(`${url.origin}${url.pathname}`).toBe(CONFIG.url);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      vnp_Version: "2.1.0",
      vnp_Command: "pay",
      vnp_TmnCode: "KEYHAUS1",
      vnp_Amount: "245000000",
      vnp_CurrCode: "VND",
      vnp_TxnRef: "KH261223-7XQ4M-1",
      vnp_OrderInfo: "Thanh toan don hang KH261223-7XQ4M",
      vnp_OrderType: "other",
      vnp_Locale: "vn",
      vnp_ReturnUrl:
        "http://localhost:3000/checkout/result?code=KH261223-7XQ4M",
      vnp_IpAddr: "203.0.113.10",
      vnp_CreateDate: "20261223200500",
      vnp_ExpireDate: "20261223202000",
      vnp_SecureHash: REQUEST_SIGNATURE,
    });
    const keys = [...url.searchParams.keys()].slice(0, -1);
    expect(keys).toEqual([...keys].sort());
  });

  it("never puts the secret in the link", () => {
    expect(buildPaymentUrl(REQUEST, CONFIG)).not.toContain(CONFIG.hashSecret);
  });
});

describe("vnpayDate", () => {
  it("is Vietnam time, midnight included", () => {
    expect(vnpayDate(new Date("2026-12-23T17:00:00Z"))).toBe("20261224000000");
    expect(vnpayDate(new Date("2026-12-31T16:59:59.999Z"))).toBe(
      "20261231235959",
    );
  });
});

describe("verifyReturn", () => {
  it("accepts VNPay's signature and reads the result", () => {
    expect(verifyReturn(answer(), CONFIG)).toEqual({
      valid: true,
      success: true,
      txnRef: "KH261223-7XQ4M-1",
      amount: 2_450_000,
      summary: {
        vnp_ResponseCode: "00",
        vnp_TransactionStatus: "00",
        vnp_TransactionNo: "14226112",
        vnp_BankCode: "NCB",
        vnp_PayDate: "20261223200812",
      },
    });
  });

  it("does not care about the order, our own parameters or letter case", () => {
    const query = new URLSearchParams([
      ["code", "KH261223-7XQ4M"],
      ["vnp_SecureHashType", "HMACSHA512"],
      ...[...answer({}, ANSWER_SIGNATURE.toUpperCase())].reverse(),
    ] as [string, string][]);
    expect(verifyReturn(query, CONFIG)).toMatchObject({ valid: true });
  });

  it("notices any change to any field", () => {
    for (const key of Object.keys(ANSWER)) {
      expect(verifyReturn(answer({ [key]: "1" }), CONFIG)).toEqual({
        valid: false,
      });
      const missing = answer();
      missing.delete(key);
      expect(verifyReturn(missing, CONFIG)).toEqual({ valid: false });
    }
    expect(verifyReturn(answer({ vnp_Extra: "1" }), CONFIG)).toEqual({
      valid: false,
    });
  });

  it("refuses a missing, short or foreign signature", () => {
    const unsigned = new URLSearchParams(ANSWER);
    expect(verifyReturn(unsigned, CONFIG)).toEqual({ valid: false });
    expect(verifyReturn(new URLSearchParams(), CONFIG)).toEqual({
      valid: false,
    });
    for (const signature of ["", "00", ANSWER_SIGNATURE.slice(0, -1), "é"]) {
      expect(verifyReturn(answer({}, signature), CONFIG)).toEqual({
        valid: false,
      });
    }
    expect(verifyReturn(answer(), { hashSecret: "another" })).toEqual({
      valid: false,
    });
  });

  it("refuses a parameter sent twice", () => {
    const twice = answer();
    twice.append("vnp_Amount", "100");
    expect(verifyReturn(twice, CONFIG)).toEqual({ valid: false });
  });

  it("only 00 on both codes is a success", () => {
    const failures: Record<string, string>[] = [
      { vnp_ResponseCode: "24" },
      { vnp_TransactionStatus: "02" },
      { vnp_ResponseCode: "24", vnp_TransactionStatus: "02" },
    ];
    for (const over of failures) {
      expect(verifyReturn(resigned(over), CONFIG)).toMatchObject({
        valid: true,
        success: false,
      });
    }
  });

  it("an amount that is not whole VND is no amount", () => {
    for (const vnp_Amount of ["", "245000050", "-100", "1e9", "abc"]) {
      expect(verifyReturn(resigned({ vnp_Amount }), CONFIG)).toMatchObject({
        valid: true,
        amount: null,
      });
    }
  });
});
