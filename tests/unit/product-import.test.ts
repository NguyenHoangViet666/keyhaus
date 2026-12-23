import { describe, expect, it } from "vitest";

import {
  missingColumns,
  parseWholeNumber,
  planImport,
  type ImportColumn,
  type ImportContext,
} from "@/lib/domain/product-import";

const context: ImportContext = {
  brands: [{ id: 1, slug: "nordkey", name: "Nordkey" }],
  categories: [{ id: 3, slug: "ban-phim-75", name: "Bàn phím 75%" }],
  products: [
    {
      id: 10,
      slug: "nordkey-n75",
      status: "active",
      variants: [
        {
          id: 100,
          sku: "NK-1",
          options: { Switch: "Yellow" },
          price: 1_000_000,
          compareAtPrice: 1_500_000,
          isActive: true,
        },
        {
          id: 101,
          sku: "NK-2",
          options: { Switch: "Brown" },
          price: 1_000_000,
          compareAtPrice: null,
          isActive: true,
        },
      ],
    },
  ],
  skuOwners: new Map([
    ["NK-1", "nordkey-n75"],
    ["NK-2", "nordkey-n75"],
    ["OTHER", "another-product"],
  ]),
};

type Cells = Partial<Record<ImportColumn, string>>;

const plan = (...rows: Cells[]) =>
  planImport(
    rows.map((cells, index) => ({ line: index + 2, cells })),
    context,
  );

const fresh: Cells = {
  product_slug: "ban-phim-moi",
  product_name: "Bàn phím mới",
  brand: "nordkey",
  category: "Bàn phím 75%",
  sku: "new-1",
  options: "Switch=Red; Màu=Trắng",
  price: "1.190.000",
  weight_g: "900",
};

describe("planImport", () => {
  it("groups rows by product and reads every column", () => {
    const { products, issues } = plan(
      {
        ...fresh,
        status: "Đang bán",
        short_description: "Ngắn gọn",
        description: "Dòng 1\nDòng 2",
        attributes: "layout=75%; connectivity=Bluetooth|2.4GHz",
        specs: "Chung > Pin = 4000 mAh; Vỏ = Nhôm",
        compare_at_price: "1.390.000",
        stock: "12",
      },
      {
        product_slug: "ban-phim-moi",
        sku: "NEW-2",
        options: "Switch=Red; Màu=Đen",
        price: "1190000",
        weight_g: "900",
      },
    );
    expect(issues).toEqual([]);
    expect(products).toEqual([
      {
        id: null,
        slug: "ban-phim-moi",
        name: "Bàn phím mới",
        brandId: 1,
        categoryId: 3,
        status: "active",
        shortDescription: "Ngắn gọn",
        description: "Dòng 1\nDòng 2",
        attributes: [
          { key: "layout", value: "75%" },
          { key: "connectivity", value: "Bluetooth" },
          { key: "connectivity", value: "2.4GHz" },
        ],
        specs: [
          { group: "Chung", label: "Pin", value: "4000 mAh" },
          { group: "Chung", label: "Vỏ", value: "Nhôm" },
        ],
        variants: [
          {
            line: 2,
            id: null,
            sku: "NEW-1",
            name: "Red / Trắng",
            options: { Switch: "Red", Màu: "Trắng" },
            price: 1_190_000,
            compareAtPrice: 1_390_000,
            stock: 12,
            weightG: 900,
          },
          expect.objectContaining({ line: 3, sku: "NEW-2", id: null }),
        ],
      },
    ]);
  });

  it("leaves empty cells of an existing product alone", () => {
    const { products, issues } = plan({
      product_slug: "nordkey-n75",
      sku: "nk-1",
      price: "1200000",
    });
    expect(issues).toEqual([]);
    expect(products[0]).toEqual({
      id: 10,
      slug: "nordkey-n75",
      variants: [
        {
          line: 2,
          id: 100,
          sku: "NK-1",
          name: undefined,
          options: undefined,
          price: 1_200_000,
          compareAtPrice: undefined,
          stock: undefined,
          weightG: undefined,
        },
      ],
    });
  });

  const issueLines = (...rows: Cells[]) =>
    plan(...rows).issues.map((issue) => `${issue.line}:${issue.column}`);

  it("reports each problem at its own row", () => {
    expect(
      issueLines(
        fresh,
        { ...fresh, sku: "NEW-2", options: "Switch=Red; Màu=Đen", price: "" },
        {
          ...fresh,
          sku: "NEW-3",
          options: "Switch=Red; Màu=Xanh",
          price: "9x",
        },
        { ...fresh, sku: "có dấu", options: "Switch=Red; Màu=Nâu" },
      ),
    ).toEqual(["3:price", "4:price", "5:sku"]);
  });

  it("needs name, brand, category and weight for something new", () => {
    expect(
      issueLines({ product_slug: "x-moi", sku: "X-1", price: "100000" }),
    ).toEqual(["2:product_name", "2:brand", "2:category", "2:weight_g"]);
  });

  it("finds unknown brands, categories, statuses and attributes", () => {
    expect(
      issueLines({
        ...fresh,
        brand: "Không có",
        category: "Không có",
        status: "bán",
        attributes: "mau=đỏ",
      }),
    ).toEqual(["2:brand", "2:category", "2:status", "2:attributes"]);
  });

  it("finds repeated and foreign SKUs", () => {
    expect(
      issueLines(
        fresh,
        { ...fresh, options: "Switch=Red; Màu=Đen" },
        { ...fresh, sku: "OTHER", options: "Switch=Red; Màu=Nâu" },
      ),
    ).toEqual(["3:sku", "4:sku"]);
  });

  it("finds repeated combinations, also with variants outside the file", () => {
    expect(issueLines(fresh, { ...fresh, sku: "NEW-2" })).toEqual([
      "3:options",
    ]);
    expect(
      issueLines({
        product_slug: "nordkey-n75",
        sku: "NK-3",
        options: "Switch=Brown",
        price: "100000",
        weight_g: "10",
      }),
    ).toEqual(["2:options"]);
  });

  it("wants the same option names for all variants of a product", () => {
    expect(
      issueLines({
        product_slug: "nordkey-n75",
        sku: "NK-3",
        options: "Màu=Đen",
        price: "100000",
        weight_g: "10",
      }),
    ).toEqual(["2:options"]);
  });

  it("wants one value per product column", () => {
    expect(
      issueLines(fresh, {
        ...fresh,
        product_name: "Tên khác",
        sku: "NEW-2",
        options: "Switch=Red; Màu=Đen",
      }),
    ).toEqual(["3:product_name"]);
  });

  it("compares the struck-through price with the one kept from before", () => {
    const row = { product_slug: "nordkey-n75", sku: "NK-1", price: "1600000" };
    expect(issueLines(row)).toEqual(["2:compare_at_price"]);
    const cleared = plan({ ...row, compare_at_price: "0" });
    expect(cleared.issues).toEqual([]);
    expect(cleared.products[0]?.variants[0]?.compareAtPrice).toBeNull();
  });

  it("refuses bad slugs, options and specs", () => {
    expect(
      issueLines(
        { ...fresh, product_slug: "" },
        { ...fresh, product_slug: "Có Dấu", sku: "B" },
        { ...fresh, sku: "C", options: "Đỏ", specs: "Pin", stock: "-1" },
        {
          ...fresh,
          product_slug: "khac",
          sku: "D",
          options: "A=1;B=2;C=3;D=4",
        },
        { ...fresh, product_slug: "khac-nua", sku: "E", options: "A=1;a=2" },
      ),
    ).toEqual([
      "2:product_slug",
      "3:product_slug",
      "4:specs",
      "4:options",
      "4:stock",
      "5:options",
      "6:options",
    ]);
  });
});

describe("reading cells", () => {
  it.each([
    ["1190000", 1_190_000],
    ["1.190.000", 1_190_000],
    ["1,190,000₫", 1_190_000],
    [" 1 190 000 đ ", 1_190_000],
    ["1.5", null],
    ["-5", null],
    ["1e6", null],
    ["", null],
  ])("%j is %s", (text, value) => {
    expect(parseWholeNumber(text)).toBe(value);
  });

  it("names the columns a file cannot do without", () => {
    expect(missingColumns(["sku", "price"])).toEqual(["product_slug"]);
    expect(missingColumns(["price", "product_slug", "sku"])).toEqual([]);
  });
});

describe("rules about the product as a whole", () => {
  const off: ImportContext = {
    ...context,
    products: context.products.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => ({
        ...variant,
        isActive: false,
      })),
    })),
  };
  const update = { product_slug: "nordkey-n75", sku: "NK-1", price: "900000" };

  it("refuses a product on sale without a variant on sale", () => {
    expect(planImport([{ line: 2, cells: update }], off).issues).toEqual([
      expect.objectContaining({ line: 2, column: "status" }),
    ]);
    // Off the shelf it may stay that way, and a new variant is on sale.
    expect(
      planImport([{ line: 2, cells: { ...update, status: "archived" } }], off)
        .issues,
    ).toEqual([]);
    expect(
      planImport(
        [
          {
            line: 2,
            cells: {
              ...update,
              sku: "NK-3",
              options: "Switch=Red",
              weight_g: "1",
            },
          },
        ],
        off,
      ).issues,
    ).toEqual([]);
  });

  it("stops at 100 variants per product", () => {
    const rows = Array.from({ length: 101 }, (_, index) => ({
      ...fresh,
      sku: `NEW-${index}`,
      options: `Switch=S${index}; Màu=Trắng`,
    }));
    expect(plan(...rows).issues).toEqual([
      expect.objectContaining({ line: 2, column: null }),
    ]);
    expect(plan(...rows.slice(1)).issues).toEqual([]);
  });
});
