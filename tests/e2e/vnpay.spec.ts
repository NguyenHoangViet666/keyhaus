import {
  addAddress,
  addToCart,
  amount,
  main,
  newPerson,
  openAccount,
  orderCodeOnPage,
  placeOrder,
  type Address,
} from "./support/shop";
import { expect, test } from "./support/test";

// PLAN 12.3, scenario 3. Shipping starts in Hưng Yên, so Hồ Chí Minh is
// another region: 40.000 for a parcel up to 1 kg.
const ADDRESS: Address = {
  phone: "0918273645",
  province: "TP. Hồ Chí Minh",
  ward: "Phường Bến Thành",
  street: "5 Lê Lợi",
};

test("3a. a VNPay payment that succeeds", async ({ page, db }) => {
  const customer = newPerson("Lý Gia Hân");
  const goods = {
    slug: "lot-chuot-mono-supply-luoi",
    sku: "MP-GRID-M",
    name: "Lót chuột Mono Supply Lưới, Size M",
  };
  const stock = await db.stock(goods.sku);

  await addToCart(page, goods);
  await openAccount(page, customer, "/checkout");
  await addAddress(page, ADDRESS);
  await main(page)
    .getByRole("radio", { name: /^VNPay/ })
    .check();
  // 220.000 + 40.000
  await placeOrder(page, "260.000₫");

  await expect(page).toHaveURL(/\/checkout\/mock-vnpay\?ref=/);
  const mockUrl = page.url();
  await expect(amount(main(page), "Số tiền")).toHaveText("260.000₫");
  const code =
    (await amount(main(page), "Đơn hàng").textContent())?.trim() ?? "";
  // The stock is held while the customer pays.
  expect(await db.stock(goods.sku)).toBe(stock - 1);
  expect(await db.order(code)).toMatchObject({
    status: "pending_payment",
    payment_status: "unpaid",
    total: 260_000,
  });

  await main(page)
    .getByRole("button", { name: "Thanh toán thành công" })
    .click();
  await expect(
    main(page).getByRole("heading", {
      level: 1,
      name: "Đã thanh toán, đơn đang chờ xác nhận",
    }),
  ).toBeVisible();
  expect(await orderCodeOnPage(page)).toBe(code);
  await expect(
    main(page).getByText("Shop đã nhận 260.000₫ qua VNPay."),
  ).toBeVisible();

  expect(await db.order(code)).toMatchObject({
    status: "pending",
    payment_method: "vnpay",
    payment_status: "paid",
    shipping_fee: 40_000,
    total: 260_000,
  });
  expect(await db.payments(code)).toEqual([
    { provider: "mock", amount: 260_000, status: "success" },
  ]);
  expect(await db.orderEvents(code)).toMatchObject([
    { from: null, to: "pending_payment", actor: null },
    { from: "pending_payment", to: "pending", actor: null },
  ]);
  expect(await db.stock(goods.sku)).toBe(stock - 1);

  // The same payment cannot be answered twice.
  await page.goto(mockUrl);
  await expect(
    main(page).getByText("Không có trang nào ở địa chỉ này"),
  ).toBeVisible();
});

test("3b. a VNPay payment that fails", async ({ page, db }) => {
  const customer = newPerson("Phan Đức Long");
  const goods = {
    slug: "cap-xoan-usb-c-mono-supply",
    sku: "CB-COIL-OR",
    name: "Cáp xoắn USB-C Mono Supply, Cam",
  };
  const stock = await db.stock(goods.sku);

  await addToCart(page, goods);
  await openAccount(page, customer, "/checkout");
  await addAddress(page, ADDRESS);
  await main(page)
    .getByRole("radio", { name: /^VNPay/ })
    .check();
  // 290.000 + 40.000
  await placeOrder(page, "330.000₫");
  await expect(page).toHaveURL(/\/checkout\/mock-vnpay\?ref=/);
  expect(await db.stock(goods.sku)).toBe(stock - 1);

  await main(page).getByRole("button", { name: "Thất bại" }).click();
  await expect(
    main(page).getByRole("heading", { level: 1, name: "Đơn đã hủy" }),
  ).toBeVisible();
  await expect(
    main(page).getByText("Thanh toán VNPay không thành công."),
  ).toBeVisible();
  await expect(
    main(page).getByText("Shop chưa nhận được tiền cho đơn này."),
  ).toBeVisible();
  const code = await orderCodeOnPage(page);

  expect(await db.order(code)).toMatchObject({
    status: "cancelled",
    payment_status: "failed",
    total: 330_000,
  });
  expect(await db.payments(code)).toEqual([
    { provider: "mock", amount: 330_000, status: "failed" },
  ]);
  expect(await db.orderEvents(code)).toMatchObject([
    { from: null, to: "pending_payment", actor: null },
    { from: "pending_payment", to: "cancelled", actor: null },
  ]);
  expect(await db.stockMovements(code)).toEqual([
    { sku: goods.sku, delta: -1, reason: "order", stockAfter: stock - 1 },
    { sku: goods.sku, delta: 1, reason: "order_cancel", stockAfter: stock },
  ]);
  expect(await db.stock(goods.sku)).toBe(stock);
});
