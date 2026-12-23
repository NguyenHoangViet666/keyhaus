import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import RegisterPage from "@/app/(auth)/register/page";
import ResultPage from "@/app/(shop)/checkout/result/page";
import { closeDb } from "@/lib/db/client";
import { canTransition } from "@/lib/domain/order-status";

import { signInAs } from "./helpers/admin";
import { asyncParts } from "./helpers/pages";
import { createCustomer, order, resetShop } from "./helpers/shop";
import { query } from "./helpers/test-db";

vi.mock(
  "next/headers",
  async () => (await import("./helpers/next-request")).nextHeadersMock,
);
vi.mock(
  "next/navigation",
  async () => (await import("./helpers/next-request")).nextNavigationMock,
);
vi.mock(
  "next/cache",
  async () => (await import("./helpers/next-request")).nextCacheMock,
);

// What pages promise has to be what the rules of PLAN 6 do.

let variantId: number;

beforeAll(async () => {
  variantId = (await resetShop())[0]!.id;
});

afterAll(closeDb);

/** The first element whose props have this name. */
function elementWith(node: ReactNode, prop: string): ReactElement | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = elementWith(child, prop);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, ReactNode>>(node)) return null;
  if (prop in node.props) return node;
  return (
    Object.values(node.props)
      .filter((value) => typeof value === "object")
      .map((value) => elementWith(value, prop))
      .find((found) => found !== null) ?? null
  );
}

describe("/checkout/result of a cancelled VNPay order", () => {
  it.each([
    ["unpaid", "Shop chưa nhận được tiền cho đơn này."],
    ["paid", "Shop sẽ hoàn tiền cho bạn"],
    ["refunded", "Shop đã hoàn 300.000₫ cho đơn này."],
  ])("%s: %s", async (paymentStatus, says) => {
    const { userId, email } = await createCustomer();
    const { order: placed } = await order(userId, [[variantId, 1]], {
      paymentMethod: "vnpay",
    });
    await query(
      `UPDATE orders SET status = 'cancelled', cancelled_reason = 'Đổi ý',
          payment_status = ?, subtotal = 300000, shipping_fee = 0, total = 300000
        WHERE id = ?`,
      [paymentStatus, placed.id],
    );
    await signInAs(email);
    const [result] = asyncParts(
      ResultPage({
        params: Promise.resolve({}),
        searchParams: Promise.resolve({ code: placed.code }),
      }),
    );
    // The part that tells the outcome, without the buttons around it.
    const outcome = elementWith(await result!(), "saysPaid");
    const html = renderToStaticMarkup(outcome);
    expect(html).toContain("Đơn đã hủy");
    expect(html).toContain(says);
    for (const other of ["chưa nhận được tiền", "sẽ hoàn tiền", "đã hoàn"]) {
      expect(html.includes(other), other).toBe(says.includes(other));
    }
  });
});

describe("/register", () => {
  it("promises no more than what customers may cancel", () => {
    const list = elementWith(
      RegisterPage({
        params: Promise.resolve({}),
        searchParams: Promise.resolve({}),
      }),
      "facts",
    );
    const facts = renderToStaticMarkup(list);
    // Confirmed is where the customer's own cancelling ends (PLAN 6.5).
    expect(canTransition("pending", "cancelled", "customer")).toBe(true);
    expect(canTransition("confirmed", "cancelled", "customer")).toBe(false);
    expect(facts).toContain("hủy đơn khi shop chưa xác nhận");
    expect(facts).not.toContain("khi chưa giao");
  });
});
