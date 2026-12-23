import { expect, test } from "./support/test";

test("home page renders in Vietnamese", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page).toHaveTitle(/KeyHaus/);
});

test("pages for development do not exist in production", async ({
  request,
}) => {
  for (const path of ["/dev/mailbox", "/dev/mailbox/1", "/dev/ui"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    const html = await response.text();
    expect(html, path).toContain("Không có trang nào ở địa chỉ này");
    // Words of the mailbox page itself, not just of its title.
    expect(html, path).not.toContain("outbox_emails");
  }
});
