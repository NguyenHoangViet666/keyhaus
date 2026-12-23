import { randomBytes } from "node:crypto";

import { expect, type Locator, type Page } from "@playwright/test";

/** What people do in several tests, always through the pages. */

/** Password of the seeded accounts (README), used for new ones as well. */
const PASSWORD = "KeyHaus@123";

export type Person = { fullName: string; email: string };

export const ADMIN: Person = {
  fullName: "Quản trị KeyHaus",
  email: "admin@keyhaus.local",
};
export const STAFF: Person = {
  fullName: "Trần Minh Khoa",
  email: "staff@keyhaus.local",
};

/** An address nobody has used, so a test can run again on the same data. */
export const newPerson = (fullName: string): Person => ({
  fullName,
  email: `e2e-${randomBytes(5).toString("hex")}@example.com`,
});

/**
 * Next.js keeps the previous page in the document, hidden. Coming from the
 * sign-in pages or the admin that is a second `main`; within the shop it is
 * more content in the same one, which only role locators leave out.
 */
export const main = (page: Page): Locator => page.locator("main:visible");

/** Whether React runs this element: its props sit on it from then on. */
export const isInteractive = (element: Locator): Promise<boolean> =>
  element.evaluate((node) =>
    Object.keys(node).some((key) => key.startsWith("__reactProps$")),
  );

/**
 * Clicks something that only works once React runs the page; a click before
 * that could be lost. What must survive an early click is tested in
 * early-choices.spec.ts.
 */
export async function press(target: Locator): Promise<void> {
  await expect
    .poll(() => isInteractive(target), {
      message: "waiting for the page to become interactive",
    })
    .toBe(true);
  await target.click();
}

/** Fills the registration form of the page that is open. */
export async function register(page: Page, person: Person): Promise<void> {
  const form = page.getByRole("region", { name: "Tạo tài khoản" });
  await form.getByLabel("Họ và tên").fill(person.fullName);
  await form.getByLabel("Email").fill(person.email);
  await form.getByRole("textbox", { name: "Mật khẩu" }).fill(PASSWORD);
  await form.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(headerAccount(page, person)).toBeVisible();
}

export const headerAccount = (page: Page, { fullName }: Person): Locator =>
  page.getByRole("link", { name: `Tài khoản của ${fullName}` });

/** Signs in and ends on `next`, a page of the shop or the admin. */
export async function signIn(
  page: Page,
  person: Person,
  next: string,
): Promise<void> {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await main(page).getByLabel("Email").fill(person.email);
  await main(page).getByRole("textbox", { name: "Mật khẩu" }).fill(PASSWORD);
  await main(page).getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(next);
}

/** An option of a product, e.g. a switch: the label is what people click. */
export const optionLabel = (page: Page, option: string): Locator =>
  main(page)
    .locator("label")
    .filter({ has: page.getByRole("radio", { name: option, exact: true }) });

export type Goods = { slug: string; sku: string; name: string };

/** Opens a variant by its link and adds it; the mini cart answers. */
export async function addToCart(
  page: Page,
  goods: Goods,
  quantity = 1,
): Promise<void> {
  await page.goto(`/p/${goods.slug}?v=${goods.sku}`);
  const area = main(page);
  await expect(area.getByText(`Mã sản phẩm ${goods.sku}`)).toBeVisible();
  for (let units = 1; units < quantity; units += 1) {
    await press(area.getByRole("button", { name: "Tăng số lượng" }));
  }
  await expect(area.getByRole("spinbutton", { name: "Số lượng" })).toHaveValue(
    String(quantity),
  );
  await press(area.getByRole("button", { name: "Thêm vào giỏ" }));
  await expect(
    page.getByRole("dialog", { name: "Giỏ hàng" }).getByRole("status"),
  ).toHaveText(`Đã thêm ${quantity} × ${goods.name}`);
}

/** Opens /register, where a new account ends on `next`. */
export async function openAccount(
  page: Page,
  person: Person,
  next: string,
): Promise<void> {
  await page.goto(`/register?next=${encodeURIComponent(next)}`);
  await register(page, person);
  await expect(page).toHaveURL(next);
}

export type Address = {
  phone: string;
  province: string;
  ward: string;
  street: string;
};

/** The first address of a new customer, typed on the checkout page. */
export async function addAddress(page: Page, address: Address): Promise<void> {
  const area = main(page);
  await area.getByLabel("Số điện thoại").fill(address.phone);
  await area.getByLabel("Tỉnh, thành phố").selectOption(address.province);
  await area.getByLabel("Xã, phường, đặc khu").fill(address.ward);
  await area.getByLabel("Số nhà, tên đường").fill(address.street);
  await area.getByRole("button", { name: "Thêm địa chỉ" }).click();
  await expect(
    area.getByRole("radio", { name: new RegExp(address.phone) }),
  ).toBeChecked();
}

/**
 * The value next to a label in a list of amounts, e.g. "Tổng cộng". Only the
 * list on screen: pages under one layout share `main` with the hidden ones.
 */
export const amount = (scope: Locator, label: string): Locator =>
  scope
    .locator("dl:visible > div")
    .filter({ has: scope.page().getByText(label, { exact: true }) })
    .locator("dd");

export async function applyCoupon(page: Page, code: string): Promise<void> {
  await main(page).getByLabel("Mã giảm giá").fill(code);
  await press(main(page).getByRole("button", { name: "Áp dụng" }));
  await expect(main(page).getByText("Đã áp dụng")).toBeVisible();
}

/** Spends points on the checkout page; `worth` is what they take off. */
export async function spendPoints(
  page: Page,
  points: number,
  worth: string,
): Promise<void> {
  await main(page).getByLabel("Dùng điểm").fill(String(points));
  await press(main(page).getByRole("button", { name: "Dùng", exact: true }));
  await expect(main(page).getByText(`Giảm ${worth}`)).toBeVisible();
}

/** Presses the order button, which must carry the total, e.g. "911.000₫". */
export async function placeOrder(page: Page, total: string): Promise<void> {
  await press(
    main(page).getByRole("button", {
      name: `Đặt hàng · ${total}`,
      exact: true,
    }),
  );
}

/** Reads the order code from the heading area of the result page. */
export async function orderCodeOnPage(page: Page): Promise<string> {
  const code = main(page)
    .getByText(/^Mã đơn KH\d{6}-[2-9A-Z]{5}$/)
    .filter({ visible: true });
  await expect(code).toBeVisible();
  const text = (await code.textContent()) ?? "";
  return text.replace("Mã đơn", "").trim();
}
