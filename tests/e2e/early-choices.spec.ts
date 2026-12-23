import type { Page } from "@playwright/test";

import {
  addAddress,
  addToCart,
  amount,
  isInteractive,
  main,
  newPerson,
  openAccount,
  optionLabel,
} from "./support/shop";
import { expect, test } from "./support/test";

/**
 * On a slow line the page can be used before its JavaScript arrives. What a
 * visitor picks by then must count once React takes over (PLAN 2.2; hook
 * `useEarlyChoices`). The scripts are held back here until `release()`.
 */
async function holdScripts(page: Page): Promise<() => void> {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_next/static/chunks/**", async (route) => {
    if (route.request().resourceType() === "script") await released;
    await route.continue();
  });
  return release;
}

/** `load` never comes while the scripts are held. */
const open = (page: Page, url: string) =>
  page.goto(url, { waitUntil: "commit" });

test("a filter ticked before hydration is applied", async ({ page }) => {
  const release = await holdScripts(page);
  await open(page, "/search?q=75");
  const bluetooth = main(page).getByRole("checkbox", { name: /^Bluetooth/ });
  await bluetooth.check();
  const products = main(page)
    .getByRole("list", { name: "Sản phẩm" })
    .getByRole("heading");
  // Nothing runs yet: the box is ticked, the list is the old one.
  expect(await isInteractive(bluetooth)).toBe(false);
  await expect(products).toHaveCount(9);
  await expect(page).toHaveURL("/search?q=75");

  release();
  await expect(page).toHaveURL("/search?q=75&connectivity=Bluetooth");
  await expect(products).toHaveCount(6);
  await expect(bluetooth).toBeChecked();
});

test("a variant picked and bought before hydration is the one in the cart", async ({
  page,
}) => {
  const release = await holdScripts(page);
  await open(page, "/p/slate-co-desk-75");
  await optionLabel(page, "Kailh Box White").click();
  const buy = main(page).getByRole("button", { name: "Thêm vào giỏ" });
  await buy.click();
  expect(await isInteractive(buy)).toBe(false);

  release();
  await expect(
    page.getByRole("dialog", { name: "Giỏ hàng" }).getByRole("status"),
  ).toHaveText(
    "Đã thêm 1 × Bàn phím Slate & Co. Desk 75, Kailh Box White / Xám",
  );
  await expect(page).toHaveURL("/p/slate-co-desk-75?v=SC-D75-KBW-GR");

  // Once, not once per click that was kept and once per choice replayed.
  await page.goto("/cart");
  const cart = main(page).getByRole("region", { name: "Sản phẩm trong giỏ" });
  await expect(cart.getByRole("spinbutton")).toHaveCount(1);
  await expect(cart.getByRole("spinbutton")).toHaveValue("1");
  await expect(cart.getByText("Kailh Box White / Xám")).toBeVisible();
});

test("an order placed before hydration is one order, paid as chosen", async ({
  page,
  db,
}) => {
  const customer = newPerson("Hồ Ngọc Mai");
  await addToCart(page, {
    slug: "bo-nho-keycap-switch-mono-supply",
    sku: "TL-PULL",
    name: "Bộ nhổ keycap và switch Mono Supply, Mặc định",
  });
  await openAccount(page, customer, "/checkout");
  await addAddress(page, {
    phone: "0987123456",
    province: "Hưng Yên",
    ward: "Phường Phố Hiến",
    street: "2 Điện Biên",
  });

  const release = await holdScripts(page);
  await open(page, "/checkout");
  await main(page)
    .getByRole("radio", { name: /^VNPay/ })
    .check();
  const submit = main(page).getByRole("button", { name: /^Đặt hàng/ });
  expect(await isInteractive(submit)).toBe(false);
  // Without JavaScript this is an ordinary form post.
  await submit.click();
  await expect(page).toHaveURL(/\/checkout\/mock-vnpay\?ref=/);
  // 150.000 + 20.000 within the province of the warehouse
  await expect(amount(main(page), "Số tiền")).toHaveText("170.000₫");
  release();

  expect(
    await db.rows(
      `SELECT o.payment_method, o.status, o.total
        FROM orders o JOIN users u ON u.id = o.user_id WHERE u.email = ?`,
      [customer.email],
    ),
  ).toEqual([
    { payment_method: "vnpay", status: "pending_payment", total: 170_000 },
  ]);
});
