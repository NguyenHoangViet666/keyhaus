import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  deleteAddressAction,
  saveAddressAction,
  setDefaultAddressAction,
} from "@/lib/actions/addresses";
import {
  chooseCheckoutAction,
  mockPaymentAction,
  placeOrderAction,
  retryPaymentAction,
} from "@/lib/actions/checkout";
import { loginAction, logoutAction } from "@/lib/actions/auth";
import { applyCouponAction } from "@/lib/actions/cart";
import { cancelOrderAction, reorderAction } from "@/lib/actions/orders";
import { createAddress } from "@/lib/addresses/service";
import { requireUser } from "@/lib/auth/dal";
import { readCouponCode } from "@/lib/cart/cookies";
import { CHECKOUT_COOKIE, readCheckoutChoice } from "@/lib/checkout/cookies";
import { listAddresses } from "@/lib/data/addresses";
import { readCheckout } from "@/lib/data/checkout";
import { getOrder, listGoods, listOrders } from "@/lib/data/orders";
import { closeDb } from "@/lib/db/client";
import { MAX_ADDRESSES } from "@/lib/domain/addresses";
import { findMockPayment } from "@/lib/orders/settlement";

import {
  cookieJar,
  form,
  nextCacheMock,
  NotFoundSignal,
  redirectOf,
  resetBrowsers,
  runAfterTasks,
  switchBrowser,
} from "./helpers/next-request";
import {
  addCoupon,
  createCustomer,
  fillCart,
  order,
  orderCount,
  orderRow,
  pointsOf,
  resetShop,
  setVariant,
  stockOf,
  type TestVariant,
} from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";
import { TEST_PASSWORD } from "./helpers/users";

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
vi.mock(
  "next/server",
  async () => (await import("./helpers/next-request")).nextServerMock,
);

// PLAN 5.1, 8.1, 8.2, 13: the Server Actions of the address book, the
// checkout and the order pages, called the way the browser calls them.

let a: TestVariant;
let b: TestVariant;

type Customer = Awaited<ReturnType<typeof createCustomer>>;

/** Signs the customer in, in a browser of their own. */
async function signIn({ email }: Customer): Promise<void> {
  switchBrowser(email);
  const target = await redirectOf(
    loginAction(null, form({ email, password: TEST_PASSWORD })),
  );
  expect(target).toBe("/account");
}

const ADDRESS = {
  recipientName: "Trần Thị Nhận",
  phone: "0987 654 321",
  provinceCode: "HN",
  ward: "Phường Cầu Giấy",
  street: "1 Xuân Thủy",
};

/** What the checkout page renders for the signed-in customer. */
async function checkoutPage() {
  const user = await requireUser("/checkout");
  const choice = await readCheckoutChoice();
  const view = await readCheckout(
    user,
    { ...choice, couponCode: await readCouponCode() },
    new Date(),
  );
  if (!view) throw new Error("the cart is empty");
  return view;
}
type Page = Awaited<ReturnType<typeof checkoutPage>>;

const orderForm = (page: Page, fields: Record<string, string> = {}) =>
  form({
    idempotencyKey: page.idempotencyKey,
    quote: page.quote ?? "",
    addressId: String(page.addressId ?? ""),
    points: String(page.points.used),
    paymentMethod: "cod",
    note: "",
    ...fields,
  });

beforeAll(async () => {
  [a, b] = (await resetShop()) as [TestVariant, TestVariant];
});

beforeEach(async () => {
  resetBrowsers();
  await runAfterTasks();
  for (const mock of Object.values(nextCacheMock)) mock.mockClear();
  await setVariant(a.id, { price: 300_000, stock: 50, weight_g: 500 });
  await setVariant(b.id, { price: 500_000, stock: 50, weight_g: 500 });
  await query("UPDATE variants SET is_active = 1 WHERE id IN (?, ?)", [
    a.id,
    b.id,
  ]);
});

afterAll(closeDb);

describe("address book (PLAN 5.1, 6.8)", () => {
  const defaults = async (userId: number) =>
    (await listAddresses(userId))
      .filter((row) => row.isDefault)
      .map((row) => row.id);

  it("adds, edits, picks the default and deletes", async () => {
    const customer = await createCustomer();
    const { userId, addressId: first } = customer;
    await signIn(customer);

    expect(await saveAddressAction(null, form(ADDRESS))).toMatchObject({
      ok: true,
    });
    const [, second] = await listAddresses(userId);
    expect(second).toMatchObject({
      recipientName: "Trần Thị Nhận",
      phone: "0987654321",
      provinceName: "Hà Nội",
      isDefault: false,
    });
    if (!second) throw new Error("no second address");

    await saveAddressAction(
      null,
      form({ ...ADDRESS, id: String(second.id), street: "2 Xuân Thủy" }),
    );
    await setDefaultAddressAction({ id: second.id });
    expect((await listAddresses(userId))[0]).toMatchObject({
      id: second.id,
      street: "2 Xuân Thủy",
      isDefault: true,
    });
    expect(await defaults(userId)).toEqual([second.id]);

    // Deleting the default hands the mark on; the last one can go too.
    expect(await deleteAddressAction({ id: second.id })).toMatchObject({
      ok: true,
    });
    expect(await defaults(userId)).toEqual([first]);
    await deleteAddressAction({ id: first });
    expect(await listAddresses(userId)).toEqual([]);

    // The first address is the default whether or not the box was ticked.
    await saveAddressAction(null, form(ADDRESS));
    expect(await defaults(userId)).toHaveLength(1);
  });

  it("explains what is missing and keeps what was typed", async () => {
    await signIn(await createCustomer());
    const state = await saveAddressAction(
      null,
      form({ ...ADDRESS, phone: "123", provinceCode: "XX", ward: "  " }),
    );
    expect(state).toMatchObject({
      ok: false,
      fieldErrors: {
        phone: [expect.stringContaining("Số điện thoại chưa đúng")],
        provinceCode: ["Chọn tỉnh, thành phố"],
        ward: ["Nhập xã, phường hoặc đặc khu"],
      },
      values: { street: "1 Xuân Thủy", phone: "123" },
    });
  });

  it("never holds more than 10, nor two defaults, whatever the tabs do", async () => {
    const { userId } = await createCustomer();
    const add = (isDefault: boolean) =>
      createAddress(userId, { ...ADDRESS, isDefault }, new Date());
    const results = await Promise.all(
      Array.from({ length: MAX_ADDRESSES + 2 }, (_, index) =>
        add(index % 2 === 0),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(
      MAX_ADDRESSES - 1,
    );
    expect(await listAddresses(userId)).toHaveLength(MAX_ADDRESSES);
    expect(await defaults(userId)).toHaveLength(1);
  });

  it("does not reach into the address book of somebody else", async () => {
    const owner = await createCustomer();
    const stranger = await createCustomer();
    await signIn(stranger);
    const before = await listAddresses(owner.userId);
    const id = owner.addressId;
    expect(
      await saveAddressAction(null, form({ ...ADDRESS, id: String(id) })),
    ).toMatchObject({ ok: false });
    expect(await setDefaultAddressAction({ id })).toMatchObject({ ok: false });
    expect(await deleteAddressAction({ id })).toMatchObject({ ok: false });
    expect(await listAddresses(owner.userId)).toEqual(before);
    expect(await listAddresses(stranger.userId)).toHaveLength(1);
  });

  it("needs a signed-in customer", async () => {
    switchBrowser("anonymous");
    expect(await redirectOf(saveAddressAction(null, form(ADDRESS)))).toContain(
      "/login?next=",
    );
  });
});

describe("checkout actions", () => {
  it("remembers the address and the points, and computes on the server", async () => {
    const customer = await createCustomer({ points: 1000 });
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 1]]);
    await saveAddressAction(
      null,
      form({ ...ADDRESS, provinceCode: "HCM", useAtCheckout: "1" }),
    );
    expect(await checkoutPage()).toMatchObject({
      cart: { shippingFee: 40_000, total: 340_000 },
      points: { balance: 1000, max: 1000, used: 0 },
    });

    await chooseCheckoutAction({ points: 500 });
    await chooseCheckoutAction({ addressId: customer.addressId });
    const page = await checkoutPage();
    expect(page).toMatchObject({
      addressId: customer.addressId,
      cart: { shippingFee: 20_000, total: 270_000 },
      points: { used: 500, problem: null },
      pointsDiscount: 50_000,
    });

    await chooseCheckoutAction({ points: 30 });
    expect(await checkoutPage()).toMatchObject({
      points: { used: 0, problem: "Dùng tối thiểu 50 điểm" },
    });
  });

  it("ignores an address of somebody else in the cookie", async () => {
    const customer = await createCustomer();
    const other = await createCustomer({ provinceCode: "HCM" });
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 1]]);
    await chooseCheckoutAction({ addressId: other.addressId });
    const page = await checkoutPage();
    expect(page.addressId).toBe(customer.addressId);
    expect(page.addresses).toHaveLength(1);
  });

  it("COD: places the order, empties the cookies, shows the result", async () => {
    const customer = await createCustomer({ points: 200 });
    await addCoupon("T-WEB");
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 2]]);
    await applyCouponAction(null, form({ code: "t-web" }));
    await chooseCheckoutAction({ points: 100 });
    const page = await checkoutPage();
    const target = await redirectOf(
      placeOrderAction(
        null,
        orderForm(page, { note: "  Giao giờ hành chính " }),
      ),
    );
    const code = new URL(target, "http://x").searchParams.get("code") ?? "";
    expect(target).toBe(`/checkout/result?code=${code}`);
    expect(await orderRow(code)).toMatchObject({
      user_id: customer.userId,
      coupon_code: "T-WEB",
      points_used: 100,
      note: "Giao giờ hành chính",
      // 600k - 60k - 10k + 20k
      total: 550_000,
    });
    expect(cookieJar().has("kh_coupon")).toBe(false);
    expect(cookieJar().has(CHECKOUT_COOKIE)).toBe(false);
    expect(nextCacheMock.updateTag).toHaveBeenCalledWith(
      `product:${a.productId}`,
    );

    // The same form once more, after everything is done: the same order.
    expect(await redirectOf(placeOrderAction(null, orderForm(page)))).toBe(
      target,
    );
    expect(await orderCount(customer.userId)).toBe(1);
  });

  it("does not listen to amounts from the browser", async () => {
    const customer = await createCustomer();
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 1]]);
    const page = await checkoutPage();
    const target = await redirectOf(
      placeOrderAction(
        null,
        orderForm(page, {
          total: "1",
          shippingFee: "0",
          pointsEarned: "9999",
          unitPrice: "1",
        }),
      ),
    );
    const code = target.split("code=")[1] ?? "";
    expect(await orderRow(code)).toMatchObject({
      total: 320_000,
      points_earned: 30,
    });
  });

  it("tells the customer about a new total and orders nothing", async () => {
    const customer = await createCustomer();
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 1]]);
    const page = await checkoutPage();
    await setVariant(a.id, { price: 350_000 });
    const state = await placeOrderAction(
      null,
      orderForm(page, { note: "Giữ lại nhé", paymentMethod: "vnpay" }),
    );
    expect(state).toMatchObject({
      ok: false,
      error: expect.stringContaining("Tổng mới là 370.000₫"),
      values: { note: "Giữ lại nhé", paymentMethod: "vnpay" },
    });
    expect(nextCacheMock.refresh).toHaveBeenCalled();
    expect(await orderCount(customer.userId)).toBe(0);
  });

  it.each([
    ["no payment method", { paymentMethod: "" }],
    ["an unknown payment method", { paymentMethod: "bitcoin" }],
    ["a key that is no UUID", { idempotencyKey: "1" }],
    ["a negative number of points", { points: "-100" }],
    ["a note that is too long", { note: "a".repeat(501) }],
    ["a quote that is no fingerprint", { quote: "340000" }],
  ])("refuses %s", async (_, fields) => {
    const customer = await createCustomer();
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 1]]);
    const page = await checkoutPage();
    expect(await placeOrderAction(null, orderForm(page, fields))).toMatchObject(
      { ok: false },
    );
    expect(await orderCount(customer.userId)).toBe(0);
  });

  it("sends visitors to the login page", async () => {
    const customer = await createCustomer();
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 1]]);
    const page = await checkoutPage();
    switchBrowser("anonymous");
    expect(await redirectOf(placeOrderAction(null, orderForm(page)))).toBe(
      "/login?next=%2Fcheckout",
    );
  });

  it("signing out forgets the address and the points", async () => {
    await signIn(await createCustomer({ points: 100 }));
    await chooseCheckoutAction({ points: 50 });
    expect(cookieJar().has(CHECKOUT_COOKIE)).toBe(true);
    await redirectOf(logoutAction());
    expect(cookieJar().has(CHECKOUT_COOKIE)).toBe(false);
  });
});

describe("mock payment (PLAN 6.11)", () => {
  async function toMockPage() {
    const customer = await createCustomer({ points: 100 });
    await signIn(customer);
    await fillCart(customer.userId, [[a.id, 1]]);
    await chooseCheckoutAction({ points: 100 });
    const page = await checkoutPage();
    const target = await redirectOf(
      placeOrderAction(null, orderForm(page, { paymentMethod: "vnpay" })),
    );
    const ref = new URL(target, "http://x").searchParams.get("ref") ?? "";
    expect(target).toBe(`/checkout/mock-vnpay?ref=${ref}`);
    return { customer, ref, code: ref.replace(/-1$/, "") };
  }

  it("success and failure lead to the result page", async () => {
    const paid = await toMockPage();
    expect(
      await redirectOf(
        mockPaymentAction(null, form({ ref: paid.ref, outcome: "success" })),
      ),
    ).toBe(`/checkout/result?code=${paid.code}`);
    expect(await orderRow(paid.code)).toMatchObject({
      status: "pending",
      payment_status: "paid",
    });
    expect(await stockOf(a.id)).toBe(49);

    const failed = await toMockPage();
    expect(
      await redirectOf(
        mockPaymentAction(null, form({ ref: failed.ref, outcome: "failure" })),
      ),
    ).toBe(`/checkout/result?code=${failed.code}`);
    expect(await orderRow(failed.code)).toMatchObject({
      status: "cancelled",
      payment_status: "failed",
    });
    expect(await stockOf(a.id)).toBe(49);
    expect(await pointsOf(failed.customer.userId)).toBe(100);
  });

  it("pressing a button of a finished payment changes nothing", async () => {
    const { ref, code, customer } = await toMockPage();
    await redirectOf(
      mockPaymentAction(null, form({ ref, outcome: "failure" })),
    );
    const before = await orderRow(code);
    expect(
      await mockPaymentAction(null, form({ ref, outcome: "success" })),
    ).toMatchObject({ ok: false });
    expect(await orderRow(code)).toEqual(before);
    expect(await findMockPayment(customer.userId, ref, new Date())).toBeNull();
  });

  it("is closed to other customers and after the deadline", async () => {
    const { ref, code, customer } = await toMockPage();
    const now = new Date();
    expect(await findMockPayment(customer.userId, ref, now)).toMatchObject({
      orderCode: code,
      txnRef: ref,
    });
    expect(
      await findMockPayment(
        customer.userId,
        ref,
        new Date(now.getTime() + 16 * 60_000),
      ),
    ).toBeNull();

    const stranger = await createCustomer();
    expect(await findMockPayment(stranger.userId, ref, now)).toBeNull();
    await signIn(stranger);
    expect(
      await mockPaymentAction(null, form({ ref, outcome: "success" })),
    ).toMatchObject({ ok: false });
    expect(await orderRow(code)).toMatchObject({ status: "pending_payment" });
  });

  it("paying again goes back to the open payment", async () => {
    const { ref, code } = await toMockPage();
    expect(await redirectOf(retryPaymentAction(null, form({ code })))).toBe(
      `/checkout/mock-vnpay?ref=${ref}`,
    );
    expect(
      await scalar("SELECT COUNT(*) FROM payments WHERE txn_ref LIKE ?", [
        `${code}%`,
      ]),
    ).toBe(1);
  });
});

describe("the customer's orders (PLAN 8.2, 13)", () => {
  it("lists own orders, newest first, page by page", async () => {
    const { userId } = await createCustomer();
    const stranger = await createCustomer();
    await order(stranger.userId, [[a.id, 1]]);
    const codes: string[] = [];
    for (let day = 1; day <= 3; day += 1) {
      const placed = await order(
        userId,
        [
          [a.id, 1],
          [b.id, 2],
        ],
        {},
        new Date(`2026-12-0${day}T03:00:00Z`),
      );
      codes.unshift(placed.order.code);
    }
    const first = await listOrders(userId, { page: 1, perPage: 2 });
    expect(first).toMatchObject({ total: 3, page: 1, pageCount: 2 });
    expect(first.orders.map((row) => row.code)).toEqual(codes.slice(0, 2));
    expect(first.orders[0]).toMatchObject({
      status: "pending",
      units: 3,
      firstItem: a.productName,
      otherItems: 1,
      refundDue: false,
    });
    const last = await listOrders(userId, { page: 99, perPage: 2 });
    expect(last).toMatchObject({ page: 2 });
    expect(last.orders.map((row) => row.code)).toEqual(codes.slice(2));
  });

  it("an order of somebody else does not exist", async () => {
    const owner = await createCustomer();
    const stranger = await createCustomer();
    const { order: placed } = await order(owner.userId, [[a.id, 1]], {
      paymentMethod: "vnpay",
    });
    const { code } = placed;
    expect((await getOrder(owner.userId, code))?.items).toHaveLength(1);
    expect(await getOrder(stranger.userId, code)).toBeNull();
    expect(await listGoods(stranger.userId, code)).toBeNull();

    await signIn(stranger);
    for (const attempt of [
      () => cancelOrderAction(null, form({ code, reason: "other" })),
      () => retryPaymentAction(null, form({ code })),
      () => reorderAction({ code }),
    ]) {
      await expect(attempt()).rejects.toBeInstanceOf(NotFoundSignal);
    }
    expect(await orderRow(code)).toMatchObject({ status: "pending_payment" });
  });

  it("cancels through the action and refreshes the product", async () => {
    const customer = await createCustomer();
    await signIn(customer);
    const { order: placed } = await order(customer.userId, [[a.id, 1]]);
    const { code } = placed;
    expect(await cancelOrderAction(null, form({ code }))).toMatchObject({
      ok: false,
      fieldErrors: { reason: ["Chọn lý do hủy đơn"] },
    });
    expect(
      await cancelOrderAction(null, form({ code, reason: "changed_mind" })),
    ).toMatchObject({ ok: true, message: `Đã hủy đơn ${code}.` });
    expect(nextCacheMock.updateTag).toHaveBeenCalledWith(
      `product:${a.productId}`,
    );
    expect(
      await cancelOrderAction(null, form({ code, reason: "changed_mind" })),
    ).toMatchObject({ ok: false, error: "Đơn này đã được hủy trước đó." });
    const read = await getOrder(customer.userId, code);
    expect(read?.events.map((event) => event.status)).toEqual([
      "pending",
      "cancelled",
    ]);
  });

  it("buys again what is still sold and names the rest", async () => {
    const customer = await createCustomer();
    await signIn(customer);
    const { order: placed } = await order(customer.userId, [
      [a.id, 4],
      [b.id, 1],
    ]);
    await fillCart(customer.userId, [[a.id, 1]]);
    await setVariant(a.id, { stock: 3 });
    await setVariant(b.id, { is_active: 0 });
    const result = await reorderAction({ code: placed.code });
    expect(result).toEqual({
      ok: true,
      data: {
        added: 2,
        problems: [
          `${a.productName}, ${a.name}: chỉ thêm được 2 trong 4 chiếc`,
          `${b.productName}, ${b.name}: đã ngừng bán`,
        ],
      },
    });
    expect(
      await query(
        `SELECT i.variant_id, i.quantity FROM cart_items i
          JOIN carts c ON c.id = i.cart_id WHERE c.user_id = ?`,
        [customer.userId],
      ),
    ).toEqual([{ variant_id: a.id, quantity: 3 }]);
  });
});
