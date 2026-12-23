import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import {
  addAddress,
  addToCart,
  ADMIN,
  main,
  newPerson,
  openAccount,
  signIn,
} from "./support/shop";
import { expect, test } from "./support/test";

/** WCAG 2.2 A and AA (PLAN 10.4), as far as a machine can tell. */
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function scan(page: Page, path: string): Promise<void> {
  await test.step(path, async () => {
    await page.goto(path);
    await expect(main(page).getByRole("heading").first()).toBeVisible();
    // Skeletons are gone: the page itself is scanned, not its placeholder.
    await expect(page.locator("[aria-busy=true]:visible")).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(WCAG)
      .analyze();
    expect
      .soft(
        violations.map(({ id, nodes }) => ({
          rule: id,
          where: nodes.map((node) => node.target.join(" ")),
        })),
        `${path} breaks accessibility rules`,
      )
      .toEqual([]);
  });
}

const LOOKS = {
  "light, desktop": {
    colorScheme: "light",
    viewport: { width: 1280, height: 800 },
  },
  "dark, phone": {
    colorScheme: "dark",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  },
} as const;

for (const [look, options] of Object.entries(LOOKS)) {
  test.describe(look, () => {
    test.use({ ...options, contextOptions: { reducedMotion: "reduce" } });

    test("pages of the shop", async ({ page }) => {
      for (const path of [
        "/",
        "/c/ban-phim",
        "/search?q=75&connectivity=Bluetooth",
        "/search?q=khong-co-gi",
        "/p/nordkey-n75",
        "/brands/nordkey",
        "/flash-sale",
        "/compare",
        "/cart",
        "/login",
        "/register",
        "/forgot-password",
      ]) {
        await scan(page, path);
      }
    });

    test("pages of a customer", async ({ page, db }) => {
      await addToCart(page, {
        slug: "lot-chuot-mono-supply-luoi",
        sku: "MP-GRID-S",
        name: "Lót chuột Mono Supply Lưới, Size S",
      });
      await scan(page, "/cart");
      await openAccount(page, newPerson("Trịnh Bảo Châu"), "/checkout");
      await scan(page, "/checkout");
      await addAddress(page, {
        phone: "0909112233",
        province: "Đà Nẵng",
        ward: "Phường Hải Châu",
        street: "12 Bạch Đằng",
      });
      await scan(page, "/checkout");

      await page.context().clearCookies();
      const { code } = await db.row<{ code: string }>(
        `SELECT o.code FROM orders o JOIN users u ON u.id = o.user_id
          WHERE u.email = 'khach@keyhaus.local' AND o.status = 'delivered'
          ORDER BY o.id LIMIT 1`,
      );
      await signIn(
        page,
        { fullName: "", email: "khach@keyhaus.local" },
        "/account",
      );
      for (const path of [
        "/account",
        "/account/orders",
        `/account/orders/${code}`,
        `/account/orders/${code}/return`,
        `/account/orders/${code}/invoice`,
        "/account/addresses",
        "/account/points",
        "/account/wishlist",
        "/account/returns",
        "/account/profile",
        `/checkout/result?code=${code}`,
      ]) {
        await scan(page, path);
      }
    });

    test("pages of the admin", async ({ page, db }) => {
      const { code } = await db.row<{ code: string }>(
        "SELECT code FROM orders WHERE status = 'delivered' ORDER BY id LIMIT 1",
      );
      const request = await db.row<{ code: string }>(
        "SELECT code FROM return_requests ORDER BY id LIMIT 1",
      );
      await signIn(page, ADMIN, "/admin");
      for (const path of [
        "/admin",
        "/admin/orders",
        `/admin/orders/${code}`,
        "/admin/returns",
        `/admin/returns/${request.code}`,
        "/admin/inventory",
        "/admin/reviews",
        "/admin/questions",
        "/admin/products",
        "/admin/products/1",
        "/admin/products/import",
        "/admin/categories",
        "/admin/brands",
        "/admin/coupons",
        "/admin/flash-sales",
        "/admin/banners",
        "/admin/users",
        "/admin/audit-log",
      ]) {
        await scan(page, path);
      }
    });
  });
}
