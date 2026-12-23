import { describe, expect, it } from "vitest";

import { fieldErrorsOf } from "@/lib/validation/common";
import { addressSchema } from "@/lib/validation/addresses";
import {
  cancelOrderSchema,
  orderCodeSchema,
  placeOrderSchema,
  txnRefSchema,
} from "@/lib/validation/orders";

const address = {
  recipientName: "Nguyễn Văn Nhận",
  phone: "0912345678",
  provinceCode: "HY",
  ward: "Phường Mỹ Hào",
  street: "12 Phố Nối",
};

describe("addressSchema (PLAN 6.8)", () => {
  it("keeps one tidy line per field", () => {
    expect(
      addressSchema.parse({
        ...address,
        ward: "  Phường   Mỹ Hào ",
        street: "12\nPhố Nối",
        isDefault: "on",
      }),
    ).toEqual({ ...address, isDefault: true });
    expect(addressSchema.parse(address).isDefault).toBe(false);
  });

  it("names every missing field", () => {
    const result = addressSchema.safeParse({ provinceCode: "XX", ward: "  " });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(fieldErrorsOf(result.error)).sort()).toEqual([
      "phone",
      "provinceCode",
      "recipientName",
      "street",
      "ward",
    ]);
  });

  it("refuses what the columns cannot hold", () => {
    for (const long of [
      { ward: "x".repeat(121) },
      { street: "x".repeat(256) },
    ]) {
      expect(addressSchema.safeParse({ ...address, ...long }).success).toBe(
        false,
      );
    }
  });
});

describe("placeOrderSchema", () => {
  const form = {
    idempotencyKey: "0d9f1f0e-6a53-4f0f-9a3c-0c4f3a2b1c5d",
    quote: "a".repeat(64),
    addressId: "12",
    points: "0",
    paymentMethod: "cod",
    note: "",
  };

  it("reads the form and ignores amounts sent along", () => {
    expect(
      placeOrderSchema.parse({ ...form, total: "1", pointsEarned: "9999" }),
    ).toEqual({ ...form, addressId: 12, points: 0, note: null });
  });

  it("trims the note and limits it to 500 characters", () => {
    expect(
      placeOrderSchema.parse({ ...form, note: " Gọi trước\r\nkhi giao " }).note,
    ).toBe("Gọi trước\nkhi giao");
    const long = placeOrderSchema.safeParse({ ...form, note: "x".repeat(501) });
    expect(long.success).toBe(false);
  });

  it.each([
    ["negative points", { points: "-100" }],
    ["fractional points", { points: "10.5" }],
    ["no address", { addressId: "" }],
    ["another payment method", { paymentMethod: "bank" }],
    ["a made-up quote", { quote: "khong" }],
    ["no key", { idempotencyKey: undefined }],
  ])("refuses %s", (_name, change) => {
    expect(placeOrderSchema.safeParse({ ...form, ...change }).success).toBe(
      false,
    );
  });
});

describe("codes", () => {
  it("takes an order code in any case, nothing else", () => {
    expect(orderCodeSchema.parse(" kh261219-7xq4m ")).toBe("KH261219-7XQ4M");
    for (const bad of ["KH261219-7XQ4", "KH261219-0XQ4M", "x", undefined]) {
      expect(orderCodeSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("takes a payment reference made of a code and an attempt", () => {
    expect(txnRefSchema.safeParse("KH261219-7XQ4M-2").success).toBe(true);
    expect(txnRefSchema.safeParse("KH261219-7XQ4M").success).toBe(false);
  });

  it("asks for a reason from the list to cancel", () => {
    const code = "KH261219-7XQ4M";
    const none = cancelOrderSchema.safeParse({ code, reason: undefined });
    expect(none.success).toBe(false);
    if (!none.success) {
      expect(fieldErrorsOf(none.error).reason).toEqual(["Chọn lý do hủy đơn"]);
    }
    expect(cancelOrderSchema.safeParse({ code, reason: "x" }).success).toBe(
      false,
    );
  });
});
