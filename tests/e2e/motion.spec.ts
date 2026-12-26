import type { Page } from "@playwright/test";

import { addToCart, amount, main, optionLabel, press } from "./support/shop";
import { expect, test } from "./support/test";

/** Animations that take any time, wherever they come from. */
const moving = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter(({ effect, playState }) => {
        const duration = Number(effect?.getComputedTiming().duration);
        return playState === "running" && duration > 1;
      })
      .map(({ effect }) => {
        const target = effect instanceof KeyframeEffect ? effect.target : null;
        return target?.outerHTML.slice(0, 120) ?? "unknown";
      }),
  );

test("the banner keyboard goes down with the keys of the visitor", async ({
  page,
}) => {
  await page.goto("/");
  const key = page.locator("[data-code=KeyH]");
  await expect(key).toBeAttached();
  await page.keyboard.down("h");
  await expect(key).toHaveAttribute("data-down");
  await page.keyboard.up("h");
  await expect(key).not.toHaveAttribute("data-down");

  // Only looked at: what is typed still arrives where it belongs.
  const search = page.getByRole("combobox", { name: "Tìm sản phẩm" });
  await search.pressSequentially("hush");
  await expect(search).toHaveValue("hush");
});

test("adding a variant to the cart keeps the place on the page", async ({
  page,
}) => {
  await page.goto("/p/slate-co-desk-75");
  await press(optionLabel(page, "Kailh Box White"));
  await expect(page).toHaveURL(/\?v=SC-D75-KBW-/);
  const buy = main(page).getByRole("button", { name: "Thêm vào giỏ" });
  await page.evaluate(() => window.scrollTo(0, 240));
  await buy.click();
  const cart = page.getByRole("dialog", { name: "Giỏ hàng" });
  await expect(cart.getByRole("status")).toContainText("Đã thêm 1 ×");
  await page.keyboard.press("Escape");
  await expect(cart).toBeHidden();
  expect(await page.evaluate(() => window.scrollY)).toBe(240);
});

test("a total that rolls can be read at every moment", async ({ page }) => {
  await addToCart(page, {
    slug: "bo-nho-keycap-switch-mono-supply",
    sku: "TL-PULL",
    name: "Bộ nhổ keycap và switch Mono Supply, Mặc định",
  });
  await page.goto("/cart");
  const subtotal = amount(main(page), "Tạm tính");
  await expect(subtotal).toHaveText("150.000₫");
  await subtotal.evaluate((element) => {
    const seen = new Set<string>();
    let rolled = false;
    new MutationObserver(() => {
      seen.add(element.textContent);
      rolled ||= element.querySelector("[data-char]") !== null;
      document.body.dataset.seen = JSON.stringify({ rolled, seen: [...seen] });
    }).observe(element, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await press(main(page).getByRole("button", { name: /^Tăng số lượng/ }));
  await expect(subtotal).toHaveText("300.000₫");
  await expect(subtotal.locator("[data-char]")).toHaveCount(0);
  const { rolled, seen } = JSON.parse(
    (await page.locator("body").getAttribute("data-seen")) ?? "{}",
  );
  expect(rolled).toBe(true);
  expect(seen).toEqual(["300.000₫"]);
});

test("nothing moves for people who ask for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("[data-code=KeyH]")).toBeAttached();
  await page.keyboard.press("h");
  expect(await moving(page)).toEqual([]);

  const card = main(page).getByRole("article").getByRole("link").first();
  await card.click();
  await expect(page).toHaveURL(/\/p\//);
  await expect(
    main(page).getByRole("region", { name: "Ảnh sản phẩm" }),
  ).toBeVisible();
  expect(await moving(page)).toEqual([]);
});
