import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { GET as sampleCsv } from "@/app/api/admin/import/sample/route";
import { GET as serveUpload } from "@/app/api/uploads/[...path]/route";
import {
  confirmImportAction,
  deleteProductAction,
  previewImportAction,
  saveProductAction,
  setProductStatusAction,
} from "@/lib/actions/admin/products";
import {
  deleteBrandAction,
  deleteCategoryAction,
  saveBrandAction,
  saveCategoryAction,
} from "@/lib/actions/admin/taxonomy";
import { uploadImageAction } from "@/lib/actions/admin/uploads";
import { getAdminProduct } from "@/lib/data/admin/products";
import { selectProduct } from "@/lib/data/catalog-queries";
import { closeDb } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import type { ProductPayload } from "@/lib/validation/admin/products";

import {
  ACCOUNTS,
  auditOf,
  lastMailId,
  mailsSince,
  signInAs,
} from "./helpers/admin";
import { form, nextCacheMock, resetBrowsers } from "./helpers/next-request";
import { raceFor } from "./helpers/race";
import {
  addFlashSale,
  booksOutOfBalance,
  createCustomer,
  order,
  resetShop,
  setVariant,
  stockOf,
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

// PLAN Phase 8: catalogue, uploads and import, on real MySQL.

let shop: TestVariant[];

beforeAll(async () => {
  shop = await resetShop();
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.admin);
  nextCacheMock.updateTag.mockClear();
});

afterAll(async () => {
  await rm(getEnv().UPLOAD_DIR, { recursive: true, force: true });
  await closeDb();
});

const save = (payload: unknown) =>
  saveProductAction(null, form({ payload: JSON.stringify(payload) }));

async function mustSave(payload: ProductPayload) {
  const result = await save(payload);
  if (!result.ok) {
    throw new Error(`${result.error} ${JSON.stringify(result.fieldErrors)}`);
  }
  return result.data;
}

/** What the form would send for a product as it is in the database. */
async function payloadFor(id: number): Promise<ProductPayload> {
  const product = await getAdminProduct(id);
  if (!product) throw new Error(`no product ${id}`);
  const indexOf = (imageId: number | null) =>
    imageId === null
      ? null
      : product.images.findIndex((image) => image.id === imageId);
  return {
    id,
    name: product.name,
    slug: product.slug,
    brandId: String(product.brandId),
    categoryId: String(product.categoryId),
    status: product.status,
    shortDescription: product.shortDescription,
    description: product.description,
    seoTitle: product.seoTitle ?? "",
    seoDescription: product.seoDescription ?? "",
    options: product.options,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      values: variant.values,
      price: String(variant.price),
      compareAtPrice: variant.compareAtPrice?.toString() ?? "",
      weightG: String(variant.weightG),
      stock: "",
      isActive: variant.isActive,
      imageIndex: indexOf(variant.imageId),
    })),
    removedVariantIds: [],
    images: product.images,
    attributes: product.attributes,
    specs: product.specs,
  };
}

let serial = 0;
async function newPayload(
  overrides: Partial<ProductPayload> = {},
): Promise<ProductPayload> {
  serial += 1;
  return {
    id: null,
    name: `Bàn phím thử ${serial}`,
    slug: `ban-phim-thu-${serial}`,
    brandId: "1",
    categoryId: "3",
    status: "active",
    shortDescription: "Gọn và êm.",
    description: "## Mô tả",
    seoTitle: "",
    seoDescription: "",
    options: ["Switch", "Màu"],
    variants: [
      ["Yellow", "Trắng"],
      ["Yellow", "Đen"],
    ].map((values, index) => ({
      id: null,
      sku: `thu-${serial}-${index}`,
      values,
      price: index === 0 ? "1.200.000" : "1300000",
      compareAtPrice: "",
      weightG: "900",
      stock: "7",
      isActive: true,
      imageIndex: null,
    })),
    removedVariantIds: [],
    images: [],
    attributes: [{ key: "layout", value: "75%" }],
    specs: [{ group: "Chung", label: "Pin", value: "4000 mAh" }],
    ...overrides,
  };
}

const variantOf = (payload: ProductPayload, index = 0) => {
  const variant = payload.variants[index];
  if (!variant) throw new Error(`no variant ${index}`);
  return variant;
};

describe("saving a product", () => {
  it("changes a price: storefront data, price range, cache tags, diff", async () => {
    const [target] = shop;
    if (!target) throw new Error("no product");
    const payload = await payloadFor(target.productId);
    const slug = payload.slug;
    const variant = variantOf(payload);
    const old = Number(variant.price);
    variant.price = "123.000";
    variant.compareAtPrice = "150000";

    const entries = await auditOf(() => mustSave(payload));

    const shown = await selectProduct(slug, new Date());
    expect(
      shown?.variants.find((row) => row.sku === variant.sku),
    ).toMatchObject({ price: 123_000, compareAtPrice: 150_000 });
    expect(
      await scalar("SELECT min_price FROM products WHERE id = ?", [
        target.productId,
      ]),
    ).toBe(123_000);
    expect(nextCacheMock.updateTag.mock.calls.flat()).toEqual([
      "catalog",
      `product:${target.productId}`,
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "product.update",
      entityType: "product",
      entityId: String(target.productId),
    });
    expect(entries[0]?.changes).toMatchObject({
      [`${variant.sku}.price`]: [old, 123_000],
    });
    expect(Object.keys(entries[0]?.changes ?? {}).sort()).toEqual(
      [`${variant.sku}.price`, `${variant.sku}.compare_at_price`].sort(),
    );
  });

  it("writes no audit entry when nothing changed", async () => {
    const payload = await payloadFor(shop[1]?.productId ?? 0);
    expect(await auditOf(() => mustSave(payload))).toEqual([]);
  });

  it("creates a product with variants, stock, search text and attributes", async () => {
    const payload = await newPayload();
    let created: Awaited<ReturnType<typeof mustSave>> | undefined;
    const entries = await auditOf(async () => {
      created = await mustSave(payload);
    });
    const product = created;
    if (!product) throw new Error("not created");
    expect(
      product.variants.map((row) => [row.sku, row.values, row.stock]),
    ).toEqual([
      [`THU-${serial}-0`, ["Yellow", "Trắng"], 7],
      [`THU-${serial}-1`, ["Yellow", "Đen"], 7],
    ]);
    expect(
      await booksOutOfBalance(
        product.variants.map((row) => row.id),
        [],
      ),
    ).toEqual([]);
    expect(
      await query(
        "SELECT delta, reason, stock_after AS stockAfter FROM inventory_movements WHERE variant_id = ?",
        [product.variants[0]?.id],
      ),
    ).toEqual([{ delta: 7, reason: "initial", stockAfter: 7 }]);
    const [row] = await query<Record<string, unknown>>(
      "SELECT search_text, min_price, max_price, published_at FROM products WHERE id = ?",
      [product.id],
    );
    expect(String(row?.search_text).split(" ")).toEqual(
      expect.arrayContaining(["ban", "phim", "75%", "yellow", "trang", "den"]),
    );
    expect(row).toMatchObject({ min_price: 1_200_000, max_price: 1_300_000 });
    expect(row?.published_at).toBeInstanceOf(Date);
    expect(entries.map((entry) => entry.action)).toEqual(["product.create"]);
    expect(entries[0]?.changes).toMatchObject({
      slug: [null, payload.slug],
      [`THU-${serial}-0`]: [
        null,
        { name: "Yellow / Trắng", price: 1_200_000, stock: 7, weight_g: 900 },
      ],
    });
    expect((await selectProduct(payload.slug, new Date()))?.name).toBe(
      payload.name,
    );
  });

  it("points at the wrong field and writes nothing", async () => {
    const taken = await payloadFor(shop[0]?.productId ?? 0);
    const cases: Array<[string, Partial<ProductPayload>]> = [
      ["name", { name: " " }],
      ["slug", { slug: "Không Hợp Lệ" }],
      ["slug", { slug: taken.slug }],
      ["brandId", { brandId: "999999" }],
      ["options", { options: ["Màu", "màu"] }],
      ["variants", { variants: [] }],
    ];
    const before = await scalar("SELECT COUNT(*) FROM products");
    for (const [field, overrides] of cases) {
      const result = await save(await newPayload(overrides));
      expect(result.ok, field).toBe(false);
      if (!result.ok) {
        expect(Object.keys(result.fieldErrors ?? {}), field).toContain(field);
      }
    }
    const broken: Array<[string, (payload: ProductPayload) => void]> = [
      ["variants.1.price", (p) => (variantOf(p, 1).price = "12,5")],
      [
        "variants.1.compareAtPrice",
        (p) => (variantOf(p, 1).compareAtPrice = "1000"),
      ],
      ["variants.1.sku", (p) => (variantOf(p, 1).sku = variantOf(p).sku)],
      ["variants.0.sku", (p) => (variantOf(p).sku = variantOf(taken).sku)],
      [
        "variants.1.options",
        (p) => (variantOf(p, 1).values = ["yellow", "trắng"]),
      ],
      ["variants.0.values.1", (p) => (variantOf(p).values = ["Yellow", ""])],
      [
        "status",
        (p) => p.variants.forEach((variant) => (variant.isActive = false)),
      ],
    ];
    for (const [field, spoil] of broken) {
      const payload = await newPayload();
      spoil(payload);
      const result = await save(payload);
      expect(result.ok, field).toBe(false);
      if (!result.ok) {
        expect(Object.keys(result.fieldErrors ?? {}), field).toContain(field);
      }
    }
    expect(await save("junk")).toMatchObject({ ok: false });
    expect(await scalar("SELECT COUNT(*) FROM products")).toBe(before);
  });

  it("keeps the price above a flash sale that has not ended", async () => {
    const product = await mustSave(await newPayload());
    const id = product.variants[0]?.id ?? 0;
    await addFlashSale(id, { salePrice: 1_000_000, quota: 5 });
    const payload = await payloadFor(product.id);
    const priced = (price: string) => {
      const [first, ...rest] = payload.variants;
      if (!first) throw new Error("no variant");
      return save({ ...payload, variants: [{ ...first, price }, ...rest] });
    };
    expect(await priced("1000000")).toMatchObject({
      ok: false,
      fieldErrors: {
        "variants.0.price": [expect.stringContaining("flash sale")],
      },
    });
    expect(await priced("1000001")).toMatchObject({ ok: true });

    // The import says so in the preview, with the row.
    const data = new FormData();
    data.set(
      "file",
      new File(
        [
          `product_slug,sku,price\n${product.slug},${product.variants[0]?.sku},900000`,
        ],
        "gia.csv",
      ),
    );
    expect(await previewImportAction(null, data)).toMatchObject({
      ok: true,
      data: {
        invalid: 1,
        rows: [{ line: 2, problems: [expect.stringContaining("flash sale")] }],
      },
    });
    await query(
      "UPDATE flash_sales SET ends_at = '2001-01-01' WHERE ends_at > '2098-01-01'",
    );
    expect(await priced("900000")).toMatchObject({ ok: true });
  });

  it("lets two variants trade SKUs and keeps the order given", async () => {
    const product = await mustSave(await newPayload());
    const payload = await payloadFor(product.id);
    const [first, second] = [variantOf(payload), variantOf(payload, 1)];
    [first.sku, second.sku] = [second.sku, first.sku];
    payload.variants.reverse();
    const saved = await mustSave(payload);
    expect(saved.variants.map((row) => [row.id, row.sku])).toEqual([
      [second.id, second.sku],
      [first.id, first.sku],
    ]);
  });

  it("removes only variants nobody has bought", async () => {
    const product = await mustSave(await newPayload());
    const [bought, unused] = product.variants;
    if (!bought || !unused) throw new Error("two variants expected");
    const { userId } = await createCustomer();
    await order(userId, [[bought.id, 1]]);

    const drop = async (id: number) => {
      const payload = await payloadFor(product.id);
      return save({
        ...payload,
        variants: payload.variants.filter((row) => row.id !== id),
        removedVariantIds: [id],
      });
    };
    expect(await drop(bought.id)).toMatchObject({
      ok: false,
      error: expect.stringContaining("đơn hàng"),
    });
    expect(await drop(unused.id)).toMatchObject({ ok: true });
    expect((await getAdminProduct(product.id))?.variants).toHaveLength(1);

    // A variant of another product is out of reach.
    const other = await payloadFor(product.id);
    variantOf(other).id = shop[0]?.id ?? 0;
    expect(await save(other)).toMatchObject({ ok: false });
  });

  it("does not touch stock that was sold while the form was open", async () => {
    const product = await mustSave(await newPayload());
    const id = product.variants[0]?.id ?? 0;
    const payload = await payloadFor(product.id);
    const { userId } = await createCustomer();
    await order(userId, [[id, 2]]);
    variantOf(payload).price = "1250000";
    await mustSave(payload);
    expect(await stockOf(id)).toBe(5);
  });

  it("saves while customers are ordering, without a deadlock", async () => {
    const product = await mustSave(await newPayload());
    const id = product.variants[0]?.id ?? 0;
    const customers = [
      await createCustomer(),
      await createCustomer(),
      await createCustomer(),
    ];
    const payload = await payloadFor(product.id);
    const results = await Promise.allSettled([
      ...customers.map(({ userId }) => order(userId, [[id, 1]])),
      save({ ...payload, name: "Tên mới" }),
    ]);
    expect(results.map((result) => result.status)).toEqual(
      results.map(() => "fulfilled"),
    );
    expect(await stockOf(id)).toBe(4);
  });

  it("takes a product off the shelf, and deletes one without a past", async () => {
    const product = await mustSave(await newPayload());
    const status = (value: string) =>
      setProductStatusAction(
        null,
        form({ id: String(product.id), status: value }),
      );
    const entries = await auditOf(() => status("archived"));
    expect(entries[0]).toMatchObject({
      action: "product.status_change",
      changes: { status: ["active", "archived"] },
    });
    expect(await selectProduct(product.slug, new Date())).toBeNull();
    await status("active");
    expect(await selectProduct(product.slug, new Date())).not.toBeNull();

    const remove = (id: number) =>
      deleteProductAction(null, form({ id: String(id) }));
    expect(await remove(product.id)).toMatchObject({ ok: true });
    expect(await getAdminProduct(product.id)).toBeNull();
    // Seeded products have been sold.
    expect(await remove(shop[0]?.productId ?? 0)).toMatchObject({
      ok: false,
      error: expect.stringContaining("Ngừng bán"),
    });
  });
});

describe("back in stock when something is sold again", () => {
  /** A sold-out variant somebody waits for; restocked while it is hidden. */
  async function waitFor(email: string, stock: number) {
    const target = shop[3]!;
    await query("UPDATE products SET status = 'active' WHERE id = ?", [
      target.productId,
    ]);
    await setVariant(target.id, { stock: 0, is_active: 1 });
    await query("DELETE FROM stock_subscriptions");
    await query(
      "INSERT INTO stock_subscriptions (variant_id, email) VALUES (?, ?)",
      [target.id, email],
    );
    const payload = await payloadFor(target.productId);
    return {
      target,
      payload,
      restock: () => setVariant(target.id, { stock }),
      mailId: await lastMailId(),
    };
  }
  const status = (id: number, value: string) =>
    setProductStatusAction(null, form({ id: String(id), status: value }));
  const told = (mailId: number) =>
    mailsSince(mailId).then((mails) => mails.map((mail) => mail.to));

  it("tells whoever waits when the product is switched on again, once", async () => {
    const { target, mailId, restock } = await waitFor(
      "bat-lai@example.com",
      20,
    );
    await status(target.productId, "archived");
    await restock();
    expect(await told(mailId)).toEqual([]);
    expect(await status(target.productId, "active")).toMatchObject({
      ok: true,
    });
    expect(await told(mailId)).toEqual(["bat-lai@example.com"]);

    await status(target.productId, "archived");
    await status(target.productId, "active");
    expect(await told(mailId)).toHaveLength(1);
  });

  it("says nothing when it is switched on without stock", async () => {
    const { target, mailId } = await waitFor("chua-co@example.com", 0);
    await status(target.productId, "archived");
    await status(target.productId, "active");
    expect(await told(mailId)).toEqual([]);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM stock_subscriptions WHERE notified_at IS NULL",
      ),
    ).toBe(1);
  });

  it("tells them when the form switches the variant on again", async () => {
    const { target, payload, mailId, restock } = await waitFor(
      "bien-the@example.com",
      5,
    );
    const withVariant = (isActive: boolean): ProductPayload => ({
      ...payload,
      variants: [
        // One more on sale, so that the product may stay active.
        ...payload.variants.map((variant) =>
          variant.id === target.id
            ? { ...variant, isActive }
            : { ...variant, isActive: true },
        ),
      ],
    });
    expect(payload.variants.length).toBeGreaterThan(1);
    await mustSave(withVariant(false));
    await restock();
    // Another edit while it is off is not a reason either.
    await mustSave({ ...withVariant(false), shortDescription: "Khác" });
    expect(await told(mailId)).toEqual([]);
    await mustSave(withVariant(true));
    expect(await told(mailId)).toEqual(["bien-the@example.com"]);
  });

  it("tells them when a CSV puts the product back on sale", async () => {
    const { target, payload, mailId, restock } = await waitFor(
      "nhap-file@example.com",
      7,
    );
    await status(target.productId, "archived");
    await restock();
    const sku = payload.variants.find((row) => row.id === target.id)?.sku;
    const data = new FormData();
    data.set(
      "file",
      new File(
        [
          `product_slug,sku,price,status,stock\n${payload.slug},${sku},450000,active,9`,
        ],
        "san-pham.csv",
      ),
    );
    expect(await confirmImportAction(null, data)).toMatchObject({
      ok: true,
      data: { done: true },
    });
    expect(await told(mailId)).toEqual(["nhap-file@example.com"]);
  });
});

describe("images", () => {
  const upload = (bytes: Uint8Array<ArrayBuffer>, name = "anh.png") => {
    const data = new FormData();
    data.set("file", new File([bytes], name, { type: "image/png" }));
    return uploadImageAction(null, data);
  };
  const png = async (width: number, height: number) =>
    new Uint8Array(
      await sharp({
        create: { width, height, channels: 3, background: "#ff5b1f" },
      })
        .png()
        .toBuffer(),
    );
  const serve = (...names: string[]) =>
    serveUpload(new Request("http://localhost/api/uploads/x"), {
      params: Promise.resolve({ path: names }),
    });

  it("stores a clean WebP copy, without EXIF, and serves it", async () => {
    const photo = new Uint8Array(
      await sharp({
        create: { width: 3000, height: 1500, channels: 3, background: "#222" },
      })
        .withExif({ IFD0: { Copyright: "bí mật" } })
        .jpeg()
        .toBuffer(),
    );
    let url = "";
    const entries = await auditOf(async () => {
      const result = await upload(photo, "../../etc/passwd.jpg");
      if (!result.ok) throw new Error(result.error);
      expect(result.data).toMatchObject({ width: 2000, height: 1000 });
      url = result.data.url;
    });
    expect(url).toMatch(/^\/api\/uploads\/[a-z0-9]{24}\.webp$/);
    expect(entries.map((entry) => entry.action)).toEqual(["upload.create"]);

    const response = await serve(url.split("/").at(-1) ?? "");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const metadata = await sharp(
      Buffer.from(await response.arrayBuffer()),
    ).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 2000 });
    expect(metadata.exif).toBeUndefined();
  });

  it("refuses everything that is not a JPG, PNG or WebP picture", async () => {
    const encoder = new TextEncoder();
    const files: Record<string, Uint8Array<ArrayBuffer>> = {
      svg: encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      html: encoder.encode("<script>alert(1)</script>"),
      "png signature only": new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
      ]),
      empty: new Uint8Array(),
      gif: encoder.encode("GIF89a"),
    };
    const count = async () => (await readdir(getEnv().UPLOAD_DIR)).length;
    const before = await count();
    for (const [name, bytes] of Object.entries(files)) {
      expect(await upload(bytes), name).toMatchObject({ ok: false });
    }
    const big = new Uint8Array(getEnv().UPLOAD_MAX_MB * 1024 * 1024 + 1);
    big.set((await png(4, 4)).slice(0, 60));
    expect(await upload(big)).toMatchObject({
      ok: false,
      error: expect.stringContaining("MB"),
    });
    // Small as a file, huge as a picture.
    const bomb = new Uint8Array(
      await sharp({
        create: { width: 9000, height: 9000, channels: 3, background: "#000" },
      })
        .png({ compressionLevel: 9 })
        .toBuffer(),
    );
    expect(await upload(bomb)).toMatchObject({ ok: false });
    expect(await count()).toBe(before);
  });

  it("serves nothing outside the upload folder", async () => {
    const outside = path.join(getEnv().UPLOAD_DIR, "..", "secret.webp");
    await mkdir(getEnv().UPLOAD_DIR, { recursive: true });
    await writeFile(outside, "secret");
    try {
      for (const names of [
        ["..", "secret.webp"],
        ["../secret.webp"],
        ["..%2Fsecret.webp"],
        ["%2e%2e", "secret.webp"],
        [".gitkeep"],
        ["a".repeat(24) + ".webp"],
        ["a".repeat(24) + ".webp", "x"],
      ]) {
        expect((await serve(...names)).status, names.join("/")).toBe(404);
      }
    } finally {
      await rm(outside);
    }
  });

  it("saves the gallery in the order given and takes only own uploads", async () => {
    const urls: string[] = [];
    for (const size of [40, 50, 60]) {
      const result = await upload(await png(size, 30));
      if (!result.ok) throw new Error(result.error);
      urls.push(result.data.url);
    }
    const payload = await newPayload({
      images: urls.map((url, index) => ({
        id: null,
        url,
        alt: `Ảnh ${index}`,
      })),
    });
    variantOf(payload, 1).imageIndex = 2;
    const product = await mustSave(payload);
    expect(product.images.map((image) => image.url)).toEqual(urls);
    expect(product.variants[1]?.imageId).toBe(product.images[2]?.id);
    expect(
      await scalar("SELECT width FROM product_images WHERE url = ?", [urls[1]]),
    ).toBe(50);

    const next = await payloadFor(product.id);
    next.images = [...next.images].reverse().slice(0, 2);
    const entries = await auditOf(() => mustSave(next));
    expect(
      (await getAdminProduct(product.id))?.images.map((image) => image.url),
    ).toEqual([urls[2], urls[1]]);
    expect(Object.keys(entries[0]?.changes ?? {})).toContain("images");

    for (const url of [
      "https://example.com/a.png",
      "/api/uploads/../../package.json",
      `/api/uploads/${"b".repeat(24)}.webp`,
      "javascript:alert(1)",
    ]) {
      expect(
        await save(await newPayload({ images: [{ id: null, url, alt: "" }] })),
        url,
      ).toMatchObject({ ok: false });
    }
  });
});

describe("categories and brands", () => {
  const category = (fields: Record<string, string>) =>
    saveCategoryAction(
      null,
      form({
        parentId: "",
        description: "",
        sort: "0",
        isActive: "on",
        ...fields,
      }),
    );
  const idOf = (table: string, slug: string) =>
    scalar(`SELECT id FROM ${table} WHERE slug = ?`, [slug]);

  it("keeps the tree at two levels", async () => {
    expect(await category({ name: "Cha", slug: "cha" })).toMatchObject({
      ok: true,
    });
    const parent = String(await idOf("categories", "cha"));
    expect(
      await category({ name: "Con", slug: "con", parentId: parent }),
    ).toMatchObject({ ok: true });
    const child = String(await idOf("categories", "con"));
    for (const [fields, field] of [
      [{ name: "Cháu", slug: "chau", parentId: child }, "parentId"],
      [{ id: parent, name: "Cha", slug: "cha", parentId: parent }, "parentId"],
      [{ id: parent, name: "Cha", slug: "cha", parentId: "1" }, "parentId"],
      [{ name: "Trùng", slug: "cha" }, "slug"],
    ] as const) {
      expect(await category(fields)).toMatchObject({
        ok: false,
        fieldErrors: { [field]: [expect.any(String)] },
      });
    }
    const remove = (id: string) => deleteCategoryAction(null, form({ id }));
    expect(await remove(parent)).toMatchObject({ ok: false });
    expect(await remove(child)).toMatchObject({ ok: true });
    expect(await remove(parent)).toMatchObject({ ok: true });
    expect(await remove("1")).toMatchObject({ ok: false });
  });

  it("puts a new category or brand name into the search text", async () => {
    const productId = shop[0]?.productId ?? 0;
    const [row] = await query<{ categoryId: number; brandId: number }>(
      "SELECT category_id AS categoryId, brand_id AS brandId FROM products WHERE id = ?",
      [productId],
    );
    const [parent] = await query<{ id: number; slug: string }>(
      "SELECT id, slug FROM categories WHERE id = (SELECT COALESCE(parent_id, id) FROM categories WHERE id = ?)",
      [row?.categoryId],
    );
    const searchText = async () =>
      (
        await query<{ text: string }>(
          "SELECT search_text AS text FROM products WHERE id = ?",
          [productId],
        )
      )[0]?.text;
    await category({
      id: String(parent?.id),
      name: "Gõ Chữ",
      slug: parent?.slug ?? "",
    });
    expect(await searchText()).toContain("go chu");
    const slug = String(
      (
        await query<{ slug: string }>("SELECT slug FROM brands WHERE id = ?", [
          row?.brandId,
        ])
      )[0]?.slug,
    );
    const entries = await auditOf(() =>
      saveBrandAction(
        null,
        form({ id: String(row?.brandId), name: "Đổi Tên", slug }),
      ),
    );
    expect(await searchText()).toContain("doi ten");
    expect(entries[0]).toMatchObject({
      action: "brand.update",
      changes: { name: [expect.any(String), "Đổi Tên"] },
    });
    expect(
      await deleteBrandAction(null, form({ id: String(row?.brandId) })),
    ).toMatchObject({ ok: false });
  });

  it("keeps the new price range when a price is saved during a rename", async () => {
    const productId = shop[2]!.productId;
    const [row] = await query<{
      brandId: number;
      brand: string;
      brandSlug: string;
      categoryId: number;
      category: string;
      categorySlug: string;
      parentId: number | null;
    }>(
      `SELECT b.id AS brandId, b.name AS brand, b.slug AS brandSlug,
          c.id AS categoryId, c.name AS category, c.slug AS categorySlug,
          c.parent_id AS parentId
        FROM products p JOIN brands b ON b.id = p.brand_id
          JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
      [productId],
    );
    if (!row) throw new Error("no product");
    const renames = {
      brand: () =>
        saveBrandAction(
          null,
          form({
            id: String(row.brandId),
            name: `${row.brand} Mới`,
            slug: row.brandSlug,
          }),
        ),
      category: () =>
        saveCategoryAction(
          null,
          form({
            id: String(row.categoryId),
            name: `${row.category} Mới`,
            slug: row.categorySlug,
            parentId: row.parentId === null ? "" : String(row.parentId),
            sort: "1",
            isActive: "on",
          }),
        ),
    };
    let price = 77_000;
    for (const [what, rename] of Object.entries(renames)) {
      price += 1_000;
      // Somebody saves the price while the rename waits for the product.
      const [result] = await raceFor(
        {
          sql: "SELECT id FROM products WHERE id = ? FOR UPDATE",
          params: [productId],
        },
        [rename],
        [
          {
            sql: "UPDATE variants SET price = ? WHERE product_id = ?",
            params: [price, productId],
          },
          {
            sql: "UPDATE products SET min_price = ?, max_price = ? WHERE id = ?",
            params: [price, price, productId],
          },
        ],
      );
      expect(result, what).toMatchObject({
        status: "fulfilled",
        value: { ok: true },
      });
      const [range] = await query(
        "SELECT min_price, max_price FROM products WHERE id = ?",
        [productId],
      );
      expect({ what, range }).toEqual({
        what,
        range: { min_price: price, max_price: price },
      });
    }
  });

  it("takes a brand logo only from our uploads", async () => {
    expect(
      await saveBrandAction(
        null,
        form({ name: "Lạ", slug: "la", logoUrl: "https://example.com/x.png" }),
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { logoUrl: [expect.any(String)] },
    });
  });
});

describe("CSV import", () => {
  const file = (text: string | Uint8Array<ArrayBuffer>) => {
    const data = new FormData();
    data.set("file", new File([text], "san-pham.csv"));
    return data;
  };
  const preview = (text: string) => previewImportAction(null, file(text));
  const confirm = (text: string) => confirmImportAction(null, file(text));
  const HEADER =
    "product_slug,product_name,brand,category,status,sku,options,price,stock,weight_g";
  const counts = async () =>
    Promise.all(
      ["products", "variants", "inventory_movements", "audit_logs"].map(
        (table) => scalar(`SELECT COUNT(*) FROM ${table}`),
      ),
    );

  it("imports the sample file as it is downloaded", async () => {
    const response = await sampleCsv();
    const bytes = new Uint8Array(await response.arrayBuffer());
    // UTF-8 with a byte order mark, so that Excel shows the accents.
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const checked = await previewImportAction(null, file(bytes));
    expect(checked).toMatchObject({
      ok: true,
      data: { invalid: 0, newProducts: 2, updatedProducts: 0 },
    });
    const entries = await auditOf(async () => {
      expect(await confirmImportAction(null, file(bytes))).toMatchObject({
        ok: true,
        data: { done: true, rows: 3, products: 2 },
      });
    });
    expect(entries.map((entry) => entry.action)).toEqual([
      "product.import",
      "product.import",
    ]);
    const id = await scalar(
      "SELECT id FROM products WHERE slug = 'ban-phim-mau-75'",
    );
    const product = await getAdminProduct(id);
    expect(product).toMatchObject({
      status: "draft",
      options: ["Switch", "Màu"],
      specs: [
        { group: "Chung", label: "Pin", value: "4000 mAh" },
        { group: "Chung", label: "Vỏ", value: "Nhôm" },
      ],
    });
    expect(product?.variants.map((row) => [row.sku, row.stock])).toEqual([
      ["MAU-75-GY-WH", 12],
      ["MAU-75-GY-BK", 8],
    ]);
    // Once more: nothing is new and nothing changes.
    expect(await auditOf(() => confirmImportAction(null, file(bytes)))).toEqual(
      [],
    );
  });

  it("names the wrong rows and writes nothing at all", async () => {
    const text = [
      HEADER,
      "sp-dung,Sản phẩm đúng,nordkey,Switch,draft,DUNG-1,,100000,5,100",
      "sp-sai,Sản phẩm sai,Không Có,Switch,draft,SAI-1,,abc,5,100",
      "",
      "sp-sai,,,,,SAI-1,Màu=Đen,100000,-3,100",
    ].join("\n");
    const before = await counts();
    const checked = await preview(text);
    if (!checked.ok) throw new Error(checked.error);
    expect(checked.data.invalid).toBe(2);
    expect(
      checked.data.rows.map((row) => [row.line, row.problems.length > 0]),
    ).toEqual([
      [2, false],
      [3, true],
      [5, true],
    ]);
    const problems = new Map(
      checked.data.rows.map((row) => [row.line, row.problems.join("\n")]),
    );
    expect(problems.get(3)).toContain("Không Có");
    expect(problems.get(3)).toContain("abc");
    expect(problems.get(5)).toContain("dòng 3");

    // The confirmation does not trust the browser: same answer, no writes.
    expect(await confirm(text)).toMatchObject({
      ok: true,
      data: { done: false, preview: { invalid: 2 } },
    });
    expect(await counts()).toEqual(before);
  });

  it("updates prices and counts stock, leaves empty cells alone", async () => {
    const [target] = shop;
    if (!target) throw new Error("no product");
    const before = await payloadFor(target.productId);
    const { sku } = variantOf(before);
    await setVariant(target.id, { stock: 0, compare_at_price: null });
    await query(
      `INSERT INTO inventory_movements (variant_id, delta, reason, stock_after)
        VALUES (?, 0, 'adjustment', 0)`,
      [target.id],
    );
    await query(
      "INSERT INTO stock_subscriptions (variant_id, email) VALUES (?, 'doi-hang@example.com')",
      [target.id],
    );
    const mailId = await lastMailId();
    const entries = await auditOf(() =>
      confirm(
        `product_slug,sku,price,stock\n${before.slug},${sku.toLowerCase()},"456.000",9`,
      ),
    );
    expect(entries[0]?.changes).toMatchObject({
      [`${sku}.stock`]: [0, 9],
      [`${sku}.price`]: [expect.any(Number), 456_000],
    });
    const after = await payloadFor(target.productId);
    expect(after.name).toBe(before.name);
    expect(after.variants).toHaveLength(before.variants.length);
    expect(await stockOf(target.id)).toBe(9);
    expect(await booksOutOfBalance([target.id], [])).toEqual([]);
    expect((await mailsSince(mailId)).map((mail) => mail.to)).toEqual([
      "doi-hang@example.com",
    ]);
  });

  it("reads what Excel saves with Vietnamese settings", async () => {
    const checked = await preview(
      `product_slug;product_name;brand;category;sku;options;price;weight_g\r\n` +
        `sp-excel;Từ Excel;nordkey;Switch;EX-1;"Màu=Đen; Cỡ=L";100000;100\r\n`,
    );
    expect(checked).toMatchObject({
      ok: true,
      data: {
        invalid: 0,
        rows: [{ options: "Màu=Đen; Cỡ=L", price: "100000" }],
      },
    });
  });

  it("refuses files it cannot read for sure", async () => {
    const latin1 = new Uint8Array([
      ...new TextEncoder().encode(`${HEADER}\nx,B`),
      0xe0,
      ...new TextEncoder().encode("n,Nordkey,Switch,draft,X-1,,100000,1,1"),
    ]);
    const cases: Record<string, string | Uint8Array<ArrayBuffer>> = {
      "UTF-8": latin1,
      "product_slug, price": "sku\nA",
      gia: "product_slug,sku,price,gia\na,b,1000,1",
      "hai lần": "product_slug,sku,price,price\na,b,1000,1",
      "chưa có dòng": `${HEADER}\n\n`,
      "tối đa": `${HEADER}\n${"a,,,,,b,,1000,1,1\n".repeat(1001)}`,
    };
    for (const [words, content] of Object.entries(cases)) {
      const result = await previewImportAction(null, file(content));
      expect(result.ok, words).toBe(false);
      if (!result.ok) expect(result.error).toContain(words);
    }
    const heavy = await previewImportAction(null, file("a".repeat(1_048_577)));
    expect(heavy).toMatchObject({
      ok: false,
      fieldErrors: { file: [expect.stringContaining("1 MB")] },
    });
  });
});
