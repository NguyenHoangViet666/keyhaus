import { grantPoints, openAdmin } from "./support/admin";
import {
  addAddress,
  ADMIN,
  amount,
  applyCoupon,
  main,
  newPerson,
  optionLabel,
  orderCodeOnPage,
  placeOrder,
  press,
  register,
  signIn,
  spendPoints,
} from "./support/shop";
import { expect, test } from "./support/test";

// PLAN 12.3, scenarios 1 and 2: one order from the search box to the review.
// The amounts are worked out by hand from the seed and PLAN 6.2-6.6:
//
//   Slate & Co. Desk 75, Kailh Box White / Xám       990.000
//   CHAOBAN, 10% (below its cap of 100.000)          -99.000  = 891.000
//   100 points at 100₫, below half of 891.000        -10.000  = 881.000
//   760g from Hưng Yên to Hà Nội, same region        +30.000
//                                                      total  = 911.000
//   points earned: 881.000 / 10.000, rounded down                  88

const GOODS = {
  slug: "slate-co-desk-75",
  sku: "SC-D75-KBW-GR",
  product: "Bàn phím Slate & Co. Desk 75",
  variant: "Kailh Box White / Xám",
};

test.describe.serial("an order from search to review", () => {
  const customer = newPerson("Đỗ Hoài An");
  let code = "";

  test("1. guest cart, new account, COD with CHAOBAN and 100 points", async ({
    page,
    newVisitor,
    db,
  }) => {
    const before = {
      stock: await db.stock(GOODS.sku),
      couponUses: await db.couponUses("CHAOBAN"),
    };

    await test.step("search for 75, keep Bluetooth only", async () => {
      await page.goto("/");
      const search = page.getByRole("banner").getByRole("combobox");
      await search.fill("75");
      await search.press("Enter");
      await expect(page).toHaveURL("/search?q=75");
      const products = main(page).getByRole("list", { name: "Sản phẩm" });
      await expect(
        products.getByRole("link", { name: "Mono Supply M75 Wired" }),
      ).toBeVisible();

      await press(main(page).getByRole("checkbox", { name: /^Bluetooth/ }));
      await expect(page).toHaveURL("/search?q=75&connectivity=Bluetooth");
      await expect(products.getByRole("heading")).toHaveCount(6);
      const names = await products.getByRole("heading").allTextContents();
      expect(names.sort()).toEqual([
        "Bàn phím Ferrum Labs F75 Pro",
        "Bàn phím Ferrum Labs F75 Titan",
        "Bàn phím Kitsune Works Kit-75",
        "Bàn phím Nordkey N75",
        "Bàn phím Pebble Audio Hush 75",
        "Bàn phím Slate & Co. Desk 75",
      ]);
    });

    await test.step("pick a variant and add it to the cart", async () => {
      await main(page).getByRole("link", { name: GOODS.product }).click();
      await expect(
        main(page).getByRole("heading", { level: 1, name: GOODS.product }),
      ).toBeVisible();
      await press(optionLabel(page, "Kailh Box White"));
      await expect(page).toHaveURL(`/p/${GOODS.slug}?v=${GOODS.sku}`);
      await expect(main(page).getByText(GOODS.sku)).toBeVisible();
      await press(main(page).getByRole("button", { name: "Thêm vào giỏ" }));

      const miniCart = page.getByRole("dialog", { name: "Giỏ hàng" });
      await expect(miniCart.getByRole("status")).toHaveText(
        `Đã thêm 1 × ${GOODS.product}, ${GOODS.variant}`,
      );
      await miniCart.getByRole("link", { name: "Xem giỏ hàng" }).click();
      await expect(page).toHaveURL("/cart");
      await expect(amount(main(page), "Tổng")).toHaveText("990.000₫");
    });

    await test.step("checkout asks for an account; the cart survives", async () => {
      await main(page).getByRole("link", { name: "Thanh toán" }).click();
      await expect(page).toHaveURL("/login?next=%2Fcheckout");
      await main(page).getByRole("link", { name: "Tạo tài khoản" }).click();
      await register(page, customer);
      await expect(page).toHaveURL("/checkout");

      await page.goto("/cart");
      const cart = main(page).getByRole("region", {
        name: "Sản phẩm trong giỏ",
      });
      await expect(
        cart.getByRole("link", { name: GOODS.product }),
      ).toBeVisible();
      await expect(cart.getByText(GOODS.variant)).toBeVisible();
      await expect(
        cart.getByRole("spinbutton", { name: /^Số lượng/ }),
      ).toHaveValue("1");
    });

    // The plan wants 100 points on this order, and a new account has none.
    await test.step("an admin grants the new customer points", async () => {
      const admin = await openAdmin(newVisitor);
      await grantPoints(admin, customer, 150);
    });

    await test.step("address, coupon and points on the checkout page", async () => {
      await page.goto("/checkout");
      const area = main(page);
      await addAddress(page, {
        phone: "0913579246",
        province: "Hà Nội",
        ward: "Phường Cầu Giấy",
        street: "18 Trần Thái Tông",
      });
      await expect(amount(area, "Phí giao hàng")).toHaveText("30.000₫");
      await expect(amount(area, "Tổng cộng")).toHaveText("1.020.000₫");

      await applyCoupon(page, "chaoban");
      await expect(amount(area, "Giảm giá")).toHaveText("-99.000₫");

      await spendPoints(page, 100, "10.000₫");

      await expect(amount(area, "Tạm tính")).toHaveText("990.000₫");
      await expect(amount(area, "100 điểm")).toHaveText("-10.000₫");
      await expect(amount(area, "Phí giao hàng")).toHaveText("30.000₫");
      await expect(amount(area, "Tổng cộng")).toHaveText("911.000₫");
      await expect(
        area.getByText("Tích 88 điểm khi đơn giao thành công."),
      ).toBeVisible();
      await expect(
        area.getByRole("radio", { name: /Tiền mặt khi nhận hàng/ }),
      ).toBeChecked();
    });

    await test.step("place the order", async () => {
      await placeOrder(page, "911.000₫");
      await expect(
        main(page).getByRole("heading", { level: 1, name: "Đã đặt hàng" }),
      ).toBeVisible();
      code = await orderCodeOnPage(page);
      await expect(page).toHaveURL(`/checkout/result?code=${code}`);
      await expect(
        main(page).getByText("Bạn trả 911.000₫ khi nhận hàng."),
      ).toBeVisible();
      await expect(amount(main(page), "Tổng cộng")).toHaveText("911.000₫");
    });

    await test.step("the database agrees", async () => {
      expect(await db.order(code)).toMatchObject({
        status: "pending",
        payment_method: "cod",
        payment_status: "unpaid",
        subtotal: 990_000,
        discount_total: 99_000,
        coupon_code: "CHAOBAN",
        points_used: 100,
        points_discount: 10_000,
        shipping_fee: 30_000,
        total: 911_000,
        points_earned: 88,
        ship_name: customer.fullName,
        ship_province_name: "Hà Nội",
      });
      expect(await db.stock(GOODS.sku)).toBe(before.stock - 1);
      expect(await db.stockMovements(code)).toEqual([
        {
          sku: GOODS.sku,
          delta: -1,
          reason: "order",
          stockAfter: before.stock - 1,
        },
      ]);
      expect(await db.couponUses("CHAOBAN")).toBe(before.couponUses + 1);
      expect(await db.points(customer.email)).toBe(50);
      expect(await db.pointLedger(customer.email)).toEqual([
        { delta: 150, reason: "admin_adjust", balance: 150 },
        { delta: -100, reason: "order_redeemed", balance: 50 },
      ]);
      expect(await db.orderEvents(code)).toMatchObject([
        { from: null, to: "pending", actor: null },
      ]);
    });

    // /dev/mailbox is a 404 in production on purpose, so the mail is read
    // where that page reads it.
    await test.step("a confirmation is in the outbox, not on its way", async () => {
      const mails = await db.mails(customer.email);
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({
        subject: `Đã nhận đơn ${code}, tổng 911.000₫`,
        status: "dev",
      });
      expect(mails[0]?.text).toContain(GOODS.product);
      expect(mails[0]?.text).toContain("911.000₫");
    });

    await test.step("the cart is empty again", async () => {
      await page.goto("/cart");
      await expect(main(page).getByText("Giỏ hàng đang trống")).toBeVisible();
    });
  });

  test("2. the shop delivers it, the customer gets points and writes a review", async ({
    page,
    newVisitor,
    db,
  }) => {
    const admin = page;
    const stock = await db.stock(GOODS.sku);

    await test.step("confirm, hand over with a tracking code, deliver", async () => {
      await signIn(admin, ADMIN, "/admin/orders");
      const orders = main(admin).getByRole("region", {
        name: "Danh sách đơn hàng",
      });
      await orders.getByRole("link", { name: code }).click();
      await expect(
        main(admin).getByRole("heading", { level: 1, name: code }),
      ).toBeVisible();

      await press(main(admin).getByRole("button", { name: "Xác nhận đơn" }));
      await admin
        .getByRole("dialog")
        .getByRole("button", { name: "Xác nhận đơn" })
        .click();

      await press(
        main(admin).getByRole("button", { name: "Giao cho vận chuyển" }),
      );
      const parcel = admin.getByRole("dialog");
      // Without a tracking code the order stays where it is (PLAN 6.5).
      await parcel.getByRole("button", { name: "Giao cho vận chuyển" }).click();
      await expect(parcel.getByLabel("Mã vận đơn")).toBeFocused();
      expect(await db.order(code)).toMatchObject({ status: "confirmed" });
      await parcel.getByLabel("Mã vận đơn").fill("TH2612-000911");
      await parcel.getByLabel("Đơn vị vận chuyển").fill("Tốc Hành Bắc Nam");
      await parcel.getByRole("button", { name: "Giao cho vận chuyển" }).click();

      await press(
        main(admin).getByRole("button", { name: "Đánh dấu đã giao" }),
      );
      await admin
        .getByRole("dialog")
        .getByRole("button", { name: "Đánh dấu đã giao" })
        .click();
      await expect(
        main(admin).getByRole("button", { name: "Chốt hoàn tất" }),
      ).toBeVisible();
    });

    const shopper = await newVisitor();

    await test.step("the customer sees the whole timeline", async () => {
      await signIn(shopper, customer, `/account/orders/${code}`);
      const area = main(shopper);
      await expect(area.getByText("TH2612-000911")).toBeVisible();
      const timeline = area
        .getByRole("heading", { name: "Tình trạng đơn" })
        .locator("..")
        .getByRole("listitem");
      await expect(timeline).toHaveCount(4);
      // Newest first.
      for (const [index, label] of [
        "Đã giao",
        "Đang giao",
        "Đã xác nhận",
        "Chờ xác nhận",
      ].entries()) {
        await expect(timeline.nth(index)).toContainText(label);
      }
      await expect(area.getByText("Đã tích 88 điểm.")).toBeVisible();
    });

    await test.step("the points are in the wallet", async () => {
      await shopper.goto("/account/points");
      // 150 granted - 100 used + 88 earned.
      await expect(main(shopper).getByText("138 điểm").first()).toBeVisible();
      await expect(main(shopper).getByText("+88")).toBeVisible();
      expect(await db.points(customer.email)).toBe(138);
      expect(await db.pointLedger(customer.email)).toEqual([
        { delta: 150, reason: "admin_adjust", balance: 150 },
        { delta: -100, reason: "order_redeemed", balance: 50 },
        { delta: 88, reason: "order_earned", balance: 138 },
      ]);
    });

    await test.step("the database agrees", async () => {
      expect(await db.order(code)).toMatchObject({
        status: "delivered",
        payment_status: "paid",
        tracking_code: "TH2612-000911",
        carrier: "Tốc Hành Bắc Nam",
        total: 911_000,
      });
      expect(await db.orderEvents(code)).toMatchObject([
        { from: null, to: "pending", actor: null },
        { from: "pending", to: "confirmed", actor: ADMIN.email },
        { from: "confirmed", to: "shipping", actor: ADMIN.email },
        { from: "shipping", to: "delivered", actor: ADMIN.email },
      ]);
      // Delivering moves no stock: it left when the order was placed.
      expect(await db.stock(GOODS.sku)).toBe(stock);
      // PLAN 6.5: a mail for every step.
      expect(await db.mails(customer.email)).toHaveLength(4);
    });

    await test.step("a review, visible to everybody", async () => {
      const title = `Gõ êm hơn mình nghĩ (${code})`;
      await shopper.goto(`/account/orders/${code}`);
      await press(
        main(shopper).getByRole("button", { name: /^Viết đánh giá/ }),
      );
      const dialog = shopper.getByRole("dialog", { name: "Viết đánh giá" });
      await dialog.getByRole("radio", { name: /^4 sao/ }).check();
      await dialog.getByLabel("Tiêu đề").fill(title);
      await dialog
        .getByLabel("Nhận xét")
        .fill("Switch click rõ, vỏ nhựa nhưng không ọp ẹp. Pin dùng hai tuần.");
      await dialog.getByRole("button", { name: "Đăng đánh giá" }).click();
      await expect(dialog).toBeHidden();
      await expect(main(shopper).getByText(title)).toBeVisible();

      const guest = await newVisitor();
      await guest.goto(`/p/${GOODS.slug}`);
      await expect(main(guest).getByText(title)).toBeVisible();
      await expect(main(guest).getByText("An Đ.").first()).toBeVisible();
      expect(
        await db.row(
          `SELECT r.rating, r.status,
              p.rating_count = (SELECT COUNT(*) FROM reviews x
                WHERE x.product_id = p.id AND x.status = 'published') AS counted,
              p.rating_avg = (SELECT ROUND(AVG(x.rating), 1) FROM reviews x
                WHERE x.product_id = p.id AND x.status = 'published') AS averaged
            FROM reviews r JOIN products p ON p.id = r.product_id
            WHERE r.title = ?`,
          [title],
        ),
      ).toEqual({ rating: 4, status: "published", counted: 1, averaged: 1 });
    });
  });
});
