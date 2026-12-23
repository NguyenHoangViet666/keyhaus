import { ADMIN, main, signIn, STAFF } from "./support/shop";
import { expect, test } from "./support/test";

// PLAN 12.3, scenario 5, and 7.5: staff run orders, not the catalogue.
const NOT_FOUND = "Không có trang nào ở địa chỉ này";
const EXPORT = "/api/admin/export/orders";

test("5. staff cannot reach /admin/products", async ({ page, db }) => {
  const exports = () =>
    db.number("SELECT COUNT(*) FROM audit_logs WHERE action = 'order.export'");
  const before = await exports();
  await signIn(page, STAFF, "/admin");
  const menu = page.getByRole("navigation", { name: "Mục quản trị" });
  await expect(menu.getByRole("link", { name: "Đơn hàng" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Sản phẩm" })).toBeHidden();

  for (const path of [
    "/admin/products",
    "/admin/products/new",
    "/admin/products/1",
    "/admin/products/import",
  ]) {
    await page.goto(path);
    await expect(main(page).getByText(NOT_FOUND), path).toBeVisible();
    await expect(main(page).getByRole("table"), path).toHaveCount(0);
  }

  // Asking for the file directly gets no further than the page.
  const answer = await page.request.get(EXPORT);
  expect(answer.status()).toBe(404);
  expect(await answer.text()).toBe("");
  expect(await exports()).toBe(before);

  // What staff are there for still works.
  await page.goto("/admin/orders");
  await expect(
    main(page).getByRole("region", { name: "Danh sách đơn hàng" }),
  ).toBeVisible();
  await expect(main(page).getByRole("link", { name: /^Xuất CSV/ })).toHaveCount(
    0,
  );
});

test("an admin reaches both", async ({ page }) => {
  await signIn(page, ADMIN, "/admin/products");
  await expect(
    main(page).getByRole("heading", { level: 1, name: "Sản phẩm" }),
  ).toBeVisible();
  await expect(main(page).getByRole("table")).toBeVisible();

  const answer = await page.request.get(EXPORT);
  expect(answer.status()).toBe(200);
  expect(answer.headers()["content-type"]).toContain("text/csv");
  expect(await answer.text()).toMatch(/KH\d{6}-/);
});

test("a visitor is sent to the login page", async ({ page }) => {
  await page.goto("/admin/products");
  await expect(page).toHaveURL("/login?next=%2Fadmin%2Fproducts");
  const answer = await page.request.get(EXPORT, { maxRedirects: 0 });
  expect(answer.status()).toBe(307);
  expect(answer.headers()["location"]).toContain("/login?next=");
});
