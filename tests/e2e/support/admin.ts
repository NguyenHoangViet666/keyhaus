import { expect, type Locator, type Page } from "@playwright/test";

import { ADMIN, main, press, signIn, type Person } from "./shop";

/** The admin's side of the tests; `admin` is a browser signed in as ADMIN. */

/** Row of an admin list that holds exactly this text in one of its cells. */
const rowOf = (admin: Page, list: string, text: string): Locator =>
  main(admin)
    .getByRole("region", { name: list })
    .getByRole("row")
    .filter({ has: admin.getByText(text, { exact: true }) });

/**
 * Opens /admin/users and adds points. New accounts have none, and otherwise
 * points only come from delivered orders: a test that spends some gets them
 * from the page the shop has for it.
 */
export async function grantPoints(
  admin: Page,
  { fullName, email }: Person,
  points: number,
): Promise<void> {
  await admin.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  const title = `Điểm của ${fullName}`;
  await press(main(admin).getByRole("button", { name: title }));
  const dialog = admin.getByRole("dialog", { name: title });
  await dialog.getByLabel("Số điểm thêm hoặc bớt").fill(String(points));
  await dialog.getByLabel("Ghi chú").fill("Quà khai trương");
  await dialog.getByRole("button", { name: "Ghi vào ví" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    rowOf(admin, "Danh sách người dùng", email).getByRole("cell", {
      name: String(points),
      exact: true,
    }),
  ).toBeVisible();
}

/** The stock of a variant as /admin/inventory shows it. */
export async function expectStockOnPage(
  admin: Page,
  sku: string,
  stock: number,
): Promise<void> {
  await admin.goto(`/admin/inventory?q=${encodeURIComponent(sku)}`);
  await expect(
    rowOf(admin, "Tồn kho theo biến thể", sku).getByRole("cell").nth(2),
  ).toHaveText(new RegExp(`(^|\\D)${stock}$`));
}

/** How often a coupon was used as /admin/coupons shows it. */
export async function expectCouponUsesOnPage(
  admin: Page,
  code: string,
  uses: number,
): Promise<void> {
  await admin.goto(`/admin/coupons?q=${encodeURIComponent(code)}`);
  await expect(
    rowOf(admin, "Danh sách coupon", code).getByRole("cell").nth(2),
  ).toHaveText(new RegExp(`^${uses}(/\\d+)?$`));
}

export async function openAdmin(
  newVisitor: () => Promise<Page>,
): Promise<Page> {
  const admin = await newVisitor();
  await signIn(admin, ADMIN, "/admin");
  return admin;
}
