import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  deleteBannerAction,
  deleteCouponAction,
  deleteFlashSaleAction,
  removeFlashItemAction,
  saveBannerAction,
  saveCouponAction,
  saveFlashItemAction,
  saveFlashSaleAction,
  switchFlashSaleAction,
} from "@/lib/actions/admin/marketing";
import {
  findFlashCandidates,
  getFlashSale,
  listBanners,
  listCoupons,
  listFlashSales,
  readBannerFilters,
  readCouponFilters,
  readFlashSaleFilters,
} from "@/lib/data/admin/marketing";
import { selectFlashSales, selectHome } from "@/lib/data/catalog-queries";
import { closeDb } from "@/lib/db/client";
import { DAY_MS, toVnInput } from "@/lib/domain/datetime";

import { ACCOUNTS, auditOf, signInAs } from "./helpers/admin";
import { form, nextCacheMock, resetBrowsers } from "./helpers/next-request";
import { raceFor, values } from "./helpers/race";
import {
  createCustomer,
  order,
  orderRow,
  resetShop,
  setVariant,
  type TestVariant,
} from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";

vi.mock(
  "next/headers",
  async () => (await import("./helpers/next-request")).nextHeadersMock,
);
vi.mock(
  "next/navigation",
  async () => (await import("./helpers/next-request")).nextNavigationMock,
);
vi.mock(
  "next/cache",
  async () => (await import("./helpers/next-request")).nextCacheMock,
);
vi.mock(
  "next/server",
  async () => (await import("./helpers/next-request")).nextServerMock,
);

// PLAN 5.3, 6.1, 6.3: coupons, banners and flash sales of the admin.

let shop: TestVariant[];

beforeAll(async () => {
  shop = await resetShop();
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.admin);
  nextCacheMock.updateTag.mockClear();
});

afterAll(closeDb);

const inDays = (days: number) =>
  toVnInput(new Date(Date.now() + days * DAY_MS));

const refusedOn = (field: string) => ({
  ok: false,
  fieldErrors: { [field]: expect.arrayContaining([expect.any(String)]) },
});

describe("coupons", () => {
  const coupon = (fields: Record<string, string>) =>
    saveCouponAction(
      null,
      form({
        code: "",
        type: "percent",
        value: "10",
        maxDiscount: "",
        minSubtotal: "0",
        usageLimit: "",
        perUserLimit: "1",
        description: "",
        startsAt: inDays(-1),
        endsAt: inDays(1),
        isActive: "on",
        ...fields,
      }),
    );
  /** 0 when there is no such code. */
  const idOf = (code: string) =>
    scalar("SELECT COALESCE(MAX(id), 0) FROM coupons WHERE code = ?", [code]);

  it("creates a code that works at checkout, whatever case it was typed in", async () => {
    const entries = await auditOf(async () => {
      expect(
        await coupon({
          code: " tet-2027 ",
          value: "20",
          maxDiscount: "50.000",
        }),
      ).toMatchObject({ ok: true });
    });
    expect(entries[0]).toMatchObject({
      action: "coupon.create",
      entityType: "coupon",
      changes: {
        code: [null, "TET-2027"],
        value: [null, 20],
        max_discount: [null, 50_000],
      },
    });
    const [variant] = shop;
    if (!variant) throw new Error("no variant");
    await setVariant(variant.id, { price: 1_000_000, stock: 50 });
    const { userId } = await createCustomer();
    const placed = await order(userId, [[variant.id, 1]], {
      couponCode: "TET-2027",
    });
    expect(await orderRow(placed.order.code)).toMatchObject({
      coupon_code: "TET-2027",
      discount_total: 50_000,
    });
  });

  it("explains what is wrong, field by field", async () => {
    await coupon({ code: "SANCO" });
    for (const [field, fields] of [
      ["code", { code: "AB" }],
      ["code", { code: "GIẢM10" }],
      ["code", { code: "sanco" }],
      ["type", { code: "X1X", type: "free" }],
      ["value", { code: "X1X", value: "91" }],
      ["value", { code: "X1X", value: "" }],
      ["value", { code: "X1X", type: "fixed", value: "500" }],
      ["maxDiscount", { code: "X1X", maxDiscount: "abc" }],
      ["endsAt", { code: "X1X", endsAt: inDays(-2) }],
      ["startsAt", { code: "X1X", startsAt: "hôm nay" }],
      ["usageLimit", { code: "X1X", usageLimit: "0" }],
      ["perUserLimit", { code: "X1X", perUserLimit: "" }],
    ] as const) {
      expect(await coupon(fields), JSON.stringify(fields)).toMatchObject(
        refusedOn(field),
      );
    }
    expect(await idOf("X1X")).toBe(0);
  });

  it("keeps only the numbers its type uses", async () => {
    await coupon({
      code: "SHIP0",
      type: "free_shipping",
      value: "99",
      maxDiscount: "10000",
    });
    expect(
      await query(
        "SELECT value, max_discount AS maxDiscount FROM coupons WHERE code = 'SHIP0'",
      ),
    ).toEqual([{ value: 0, maxDiscount: null }]);
  });

  it("changes a used code only in ways its orders can live with", async () => {
    const id = String(await idOf("TET-2027"));
    const edit = (fields: Record<string, string>) =>
      coupon({ id, code: "TET-2027", ...fields });
    expect(await edit({ code: "KHAC" })).toMatchObject(refusedOn("code"));
    const { userId } = await createCustomer();
    await order(userId, [[shop[0]?.id ?? 0, 1]], { couponCode: "TET-2027" });
    expect(await edit({ usageLimit: "1" })).toMatchObject(
      refusedOn("usageLimit"),
    );
    const entries = await auditOf(() =>
      edit({ usageLimit: "2", isActive: "" }),
    );
    expect(entries[0]?.changes).toMatchObject({
      usage_limit: [null, 2],
      is_active: [true, false],
    });
    expect(await deleteCouponAction(null, form({ id }))).toMatchObject({
      ok: false,
    });
    const unused = String(await idOf("SANCO"));
    expect(await deleteCouponAction(null, form({ id: unused }))).toMatchObject({
      ok: true,
    });
    expect(await idOf("SANCO")).toBe(0);
  });

  it("does not lose a use when it is edited during a checkout", async () => {
    await coupon({ code: "DUA", usageLimit: "5" });
    const id = String(await idOf("DUA"));
    const { userId } = await createCustomer();
    values(
      await raceFor<unknown>(
        {
          sql: "SELECT id FROM coupons WHERE code = ? FOR UPDATE",
          params: ["DUA"],
        },
        [
          () => order(userId, [[shop[0]?.id ?? 0, 1]], { couponCode: "DUA" }),
          () => coupon({ id, code: "DUA", usageLimit: "9", value: "11" }),
        ],
      ),
    );
    expect(
      await query(
        "SELECT used_count AS used, usage_limit AS total FROM coupons WHERE id = ?",
        [id],
      ),
    ).toEqual([{ used: 1, total: 9 }]);
  });

  it("filters by phase", async () => {
    await coupon({ code: "MAI-MOT", startsAt: inDays(1), endsAt: inDays(2) });
    const codes = async (phase: string) =>
      (
        await listCoupons(readCouponFilters({ phase }), 1, new Date())
      ).items.map((row) => row.code);
    expect(await codes("upcoming")).toEqual(["MAI-MOT"]);
    expect(await codes("off")).toContain("TET-2027");
    expect(await codes("running")).toContain("DUA");
    expect(await codes("running")).not.toContain("MAI-MOT");
  });
});

describe("banners", () => {
  const seedImage = async () =>
    (
      await query<{ id: number; url: string }>(
        "SELECT id, image_url AS url FROM banners WHERE placement = 'home_strip'",
      )
    )[0] ?? { id: 0, url: "" };
  const banner = (fields: Record<string, string>) =>
    saveBannerAction(
      null,
      form({
        title: "Khuyến mãi",
        subtitle: "",
        imageUrl: "",
        linkUrl: "/flash-sale",
        placement: "home_strip",
        sort: "0",
        startsAt: "",
        endsAt: "",
        isActive: "on",
        ...fields,
      }),
    );

  it("changes what the home page shows", async () => {
    const { id, url } = await seedImage();
    const edit = (fields: Record<string, string>) =>
      banner({ id: String(id), imageUrl: url, ...fields });
    const entries = await auditOf(() => edit({ title: "Tết sớm" }));
    expect((await selectHome(new Date())).strip?.title).toBe("Tết sớm");
    expect(nextCacheMock.updateTag).toHaveBeenCalledWith("home");
    expect(entries[0]).toMatchObject({
      action: "banner.update",
      changes: { title: [expect.any(String), "Tết sớm"] },
    });

    await edit({ title: "Tết sớm", startsAt: inDays(1) });
    expect((await selectHome(new Date())).strip).toBeNull();
    expect(
      (
        await listBanners(
          readBannerFilters({ phase: "upcoming" }),
          1,
          new Date(),
        )
      ).total,
    ).toBe(1);
    expect(
      await deleteBannerAction(null, form({ id: String(id) })),
    ).toMatchObject({ ok: true });
  });

  it("links into the shop only and wants an uploaded picture", async () => {
    for (const linkUrl of [
      "https://example.com",
      "//example.com",
      "/\\example.com",
      "javascript:alert(1)",
      "",
    ]) {
      expect(await banner({ linkUrl }), linkUrl).toMatchObject({
        ok: false,
        fieldErrors: { linkUrl: expect.any(Array) },
      });
    }
    for (const imageUrl of ["", "https://example.com/a.png", "/seed/x.svg"]) {
      expect(await banner({ imageUrl }), imageUrl).toMatchObject(
        refusedOn("imageUrl"),
      );
    }
    expect(
      await banner({ startsAt: inDays(2), endsAt: inDays(1) }),
    ).toMatchObject({ ok: false });
  });
});

describe("flash sales", () => {
  const sale = (fields: Record<string, string>) =>
    saveFlashSaleAction(null, form(fields));
  const newSale = async (name: string, from: number, to: number) => {
    const result = await sale({
      name,
      startsAt: inDays(from),
      endsAt: inDays(to),
    });
    if (!result.ok) throw new Error(result.error);
    return scalar("SELECT MAX(id) FROM flash_sales");
  };
  const turn = (id: number, on: boolean) =>
    switchFlashSaleAction(
      null,
      form({ id: String(id), ...(on ? { isActive: "on" } : {}) }),
    );
  const item = (
    flashSaleId: number,
    variantId: number,
    salePrice = "500000",
    quota = "5",
  ) =>
    saveFlashItemAction(
      null,
      form({
        flashSaleId: String(flashSaleId),
        variantId: String(variantId),
        salePrice,
        quota,
      }),
    );
  const itemId = (saleId: number, variantId: number) =>
    scalar(
      "SELECT id FROM flash_sale_items WHERE flash_sale_id = ? AND variant_id = ?",
      [saleId, variantId],
    );
  const variantAt = (index: number) => shop[index]?.id ?? 0;

  beforeAll(async () => {
    for (const variant of shop) {
      await setVariant(variant.id, {
        price: 1_000_000,
        compare_at_price: null,
        stock: 50,
      });
    }
  });

  it("goes from an empty sale to a price customers pay", async () => {
    const variantId = variantAt(1);
    const id = await newSale("Cuối tuần", -1, 1);
    expect((await getFlashSale(id, new Date()))?.phase).toBe("off");
    expect(await turn(id, true)).toMatchObject({
      ok: false,
      error: expect.stringContaining("Thêm sản phẩm"),
    });
    expect(await item(id, variantId, "1000000")).toMatchObject(
      refusedOn("salePrice"),
    );
    const added = await auditOf(() => item(id, variantId, "700.000", "2"));
    expect(added[0]).toMatchObject({
      action: "flash_sale.update",
      entityId: String(id),
    });
    expect(Object.values(added[0]?.changes ?? {})).toEqual(
      expect.arrayContaining([
        [null, 700_000],
        [null, 2],
      ]),
    );
    nextCacheMock.updateTag.mockClear();
    expect(await turn(id, true)).toMatchObject({ ok: true });
    expect(nextCacheMock.updateTag.mock.calls.flat()).toEqual(
      expect.arrayContaining([
        "catalog",
        "home",
        `product:${shop[1]?.productId}`,
      ]),
    );
    const shown = await selectFlashSales(new Date());
    expect(shown.sales.map((row) => row.name)).toEqual(["Cuối tuần"]);
    expect(shown.sales[0]?.items).toMatchObject([
      { salePrice: 700_000, quota: 2 },
    ]);

    const { userId } = await createCustomer();
    const placed = await order(userId, [[variantId, 1]]);
    expect((await orderRow(placed.order.code)).subtotal).toBe(700_000);

    // Somebody bought it: it stays, and the units cannot drop below 1.
    expect(
      await removeFlashItemAction(
        null,
        form({ flashSaleId: String(id), variantId: String(variantId) }),
      ),
    ).toMatchObject({ ok: false, error: expect.stringContaining("đơn mua") });
    expect(
      await deleteFlashSaleAction(null, form({ id: String(id) })),
    ).toMatchObject({ ok: false });
    await item(id, variantId, "700000", "1");
    const next = await order(userId, [[variantId, 1]]);
    expect((await orderRow(next.order.code)).subtotal).toBe(1_000_000);
    expect(await item(id, variantId, "700000", "0")).toMatchObject(
      refusedOn("quota"),
    );
    await turn(id, false);
    expect((await selectFlashSales(new Date())).sales).toEqual([]);
  });

  it("refuses fewer units than sold", async () => {
    const id = await newSale("Đã bán", -1, 1);
    await item(id, variantAt(2), "600000", "5");
    await query("UPDATE flash_sale_items SET sold = 3 WHERE id = ?", [
      await itemId(id, variantAt(2)),
    ]);
    expect(await item(id, variantAt(2), "600000", "2")).toMatchObject(
      refusedOn("quota"),
    );
    expect(await item(id, variantAt(2), "600000", "3")).toMatchObject({
      ok: true,
    });
  });

  it("never runs two at once, also when both are switched on together", async () => {
    const first = await newSale("A", 10, 12);
    const second = await newSale("B", 11, 13);
    const after = await newSale("C", 12, 13);
    for (const id of [first, second, after]) await item(id, variantAt(3));
    const results = values(
      await raceFor(
        { sql: "SELECT id FROM flash_sales FOR UPDATE", params: [] },
        [() => turn(first, true), () => turn(second, true)],
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    // Leave A on, whoever won.
    await turn(second, false);
    await turn(first, true);
    expect(await turn(second, true)).toMatchObject(refusedOn("startsAt"));
    // One may begin when the other ends.
    expect(await turn(after, true)).toMatchObject({ ok: true });
    // Moving the window of a sale that is on is checked as well.
    expect(
      await sale({
        id: String(after),
        name: "C",
        startsAt: inDays(11),
        endsAt: inDays(13),
      }),
    ).toMatchObject(refusedOn("startsAt"));
    await turn(first, false);
    await turn(after, false);
  });

  it("checks prices again when it is switched on", async () => {
    const id = await newSale("Giá cũ", 20, 21);
    await item(id, variantAt(4), "900000");
    await setVariant(variantAt(4), { price: 800_000 });
    expect(await turn(id, true)).toMatchObject({
      ok: false,
      error: expect.stringContaining("không thấp hơn"),
    });
  });

  it("removes a product, but not the last one of a sale that is on", async () => {
    const id = await newSale("Hai món", 30, 31);
    await item(id, variantAt(2));
    await item(id, variantAt(3));
    await turn(id, true);
    const remove = (variantId: number) =>
      removeFlashItemAction(
        null,
        form({ flashSaleId: String(id), variantId: String(variantId) }),
      );
    expect(await remove(variantAt(2))).toMatchObject({ ok: true });
    expect(await remove(variantAt(3))).toMatchObject({ ok: false });
    await turn(id, false);
    const entries = await auditOf(() =>
      deleteFlashSaleAction(null, form({ id: String(id) })),
    );
    expect(entries[0]).toMatchObject({ action: "flash_sale.delete" });
    expect(await getFlashSale(id, new Date())).toBeNull();
  });

  it("leaves a sale that has ended alone", async () => {
    const id = await newSale("Xong", -2, 1);
    await item(id, variantAt(2));
    await query("UPDATE flash_sales SET ends_at = ? WHERE id = ?", [
      new Date(Date.now() - 1000),
      id,
    ]);
    for (const result of [
      await turn(id, true),
      await item(id, variantAt(3)),
      await sale({
        id: String(id),
        name: "X",
        startsAt: inDays(1),
        endsAt: inDays(2),
      }),
      await deleteFlashSaleAction(null, form({ id: String(id) })),
    ]) {
      expect(result).toMatchObject({
        ok: false,
        error: expect.stringContaining("kết thúc"),
      });
    }
    expect(
      await sale({ name: "Quá khứ", startsAt: inDays(-3), endsAt: inDays(-2) }),
    ).toMatchObject(refusedOn("endsAt"));
    const ended = await listFlashSales(
      readFlashSaleFilters({ q: "xong", phase: "ended" }),
      1,
      new Date(),
    );
    expect(ended.items.map((row) => row.id)).toEqual([id]);
  });

  it("offers variants on sale that are not in it yet", async () => {
    const [variant] = await query<{ sku: string }>(
      "SELECT sku FROM variants WHERE id = ?",
      [variantAt(5)],
    );
    const sku = variant?.sku ?? "";
    expect(
      (await findFlashCandidates(sku, [])).map((row) => row.variantId),
    ).toContain(variantAt(5));
    expect(
      (await findFlashCandidates(sku, [variantAt(5)])).map(
        (row) => row.variantId,
      ),
    ).not.toContain(variantAt(5));
    expect(await findFlashCandidates("", [])).toEqual([]);
  });
});
