import {
  expectCouponUsesOnPage,
  expectStockOnPage,
  grantPoints,
  openAdmin,
} from "./support/admin";
import {
  addAddress,
  addToCart,
  amount,
  applyCoupon,
  main,
  newPerson,
  openAccount,
  orderCodeOnPage,
  placeOrder,
  press,
  spendPoints,
} from "./support/shop";
import { expect, test } from "./support/test";

// PLAN 12.3, scenario 4. By hand:
//   2 x 450.000                                             900.000
//   GIAM50K                                  -50.000      = 850.000
//   200 points at 100₫                       -20.000      = 830.000
//   1.800g from Hưng Yên to Hải Phòng, same region:
//   30.000 + 2 started steps of 500g x 5.000 +40.000
//                                              total      = 870.000
const GOODS = {
  slug: "lot-chuot-mono-supply-luoi",
  sku: "MP-GRID-XL",
  name: "Lót chuột Mono Supply Lưới, Size XL",
};

test("4. cancelling a pending order gives everything back", async ({
  page,
  newVisitor,
  db,
}) => {
  const customer = newPerson("Vũ Khánh Linh");
  const stock = await db.stock(GOODS.sku);
  const uses = await db.couponUses("GIAM50K");
  let code = "";

  await addToCart(page, GOODS, 2);
  await openAccount(page, customer, "/checkout");
  const admin = await openAdmin(newVisitor);
  await grantPoints(admin, customer, 250);
  await expectStockOnPage(admin, GOODS.sku, stock);
  await expectCouponUsesOnPage(admin, "GIAM50K", uses);

  await test.step("order with a coupon and points", async () => {
    await page.goto("/checkout");
    await addAddress(page, {
      phone: "0356789012",
      province: "Hải Phòng",
      ward: "Phường Lê Chân",
      street: "40 Tô Hiệu",
    });
    await applyCoupon(page, "GIAM50K");
    await spendPoints(page, 200, "20.000₫");
    await expect(amount(main(page), "Phí giao hàng")).toHaveText("40.000₫");
    await placeOrder(page, "870.000₫");
    await expect(
      main(page).getByRole("heading", { level: 1, name: "Đã đặt hàng" }),
    ).toBeVisible();
    code = await orderCodeOnPage(page);

    await expectStockOnPage(admin, GOODS.sku, stock - 2);
    await expectCouponUsesOnPage(admin, "GIAM50K", uses + 1);
    expect(await db.stock(GOODS.sku)).toBe(stock - 2);
    expect(await db.couponUses("GIAM50K")).toBe(uses + 1);
    expect(await db.points(customer.email)).toBe(50);
  });

  await test.step("the customer cancels it", async () => {
    await main(page).getByRole("link", { name: "Xem chi tiết đơn" }).click();
    await press(main(page).getByRole("button", { name: "Hủy đơn" }));
    const dialog = page.getByRole("dialog", { name: `Hủy đơn ${code}?` });
    await dialog.getByRole("radio", { name: "Không muốn mua nữa" }).check();
    await dialog.getByRole("button", { name: "Hủy đơn" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      main(page).getByRole("listitem").filter({ hasText: "Đã hủy" }).first(),
    ).toBeVisible();
    await expect(
      main(page).getByRole("button", { name: "Hủy đơn" }),
    ).toBeHidden();
  });

  await test.step("stock, coupon and points are back", async () => {
    await expectStockOnPage(admin, GOODS.sku, stock);
    await expectCouponUsesOnPage(admin, "GIAM50K", uses);
    await page.goto("/account/points");
    await expect(main(page).getByText("250 điểm").first()).toBeVisible();
    await expect(main(page).getByText("+200")).toBeVisible();

    expect(await db.stock(GOODS.sku)).toBe(stock);
    expect(await db.stockMovements(code)).toEqual([
      { sku: GOODS.sku, delta: -2, reason: "order", stockAfter: stock - 2 },
      { sku: GOODS.sku, delta: 2, reason: "order_cancel", stockAfter: stock },
    ]);
    expect(await db.couponUses("GIAM50K")).toBe(uses);
    expect(await db.pointLedger(customer.email)).toEqual([
      { delta: 250, reason: "admin_adjust", balance: 250 },
      { delta: -200, reason: "order_redeemed", balance: 50 },
      { delta: 200, reason: "order_cancel_refund", balance: 250 },
    ]);
    expect(await db.points(customer.email)).toBe(250);
    expect(await db.order(code)).toMatchObject({
      status: "cancelled",
      payment_status: "unpaid",
      cancelled_reason: "Không muốn mua nữa.",
      total: 870_000,
    });
    expect(await db.orderEvents(code)).toMatchObject([
      { from: null, to: "pending", actor: null },
      {
        from: "pending",
        to: "cancelled",
        actor: null,
        note: "Khách hủy: Không muốn mua nữa",
      },
    ]);
    expect(
      (await db.mails(customer.email)).map((mail) => mail.subject),
    ).toEqual([`Đã nhận đơn ${code}, tổng 870.000₫`, `Đơn ${code} đã hủy`]);
  });
});
