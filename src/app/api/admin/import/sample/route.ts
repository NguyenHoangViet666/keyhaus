import { asc, isNotNull } from "drizzle-orm";

import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { db } from "@/lib/db/client";
import { brands, categories } from "@/lib/db/schema";
import { CSV_BOM, csvLine } from "@/lib/domain/csv";
import { IMPORT_COLUMNS, type ImportColumn } from "@/lib/domain/product-import";

type Row = Partial<Record<ImportColumn, string | number>>;

/**
 * Sample file of the product import. Names a brand and a category the shop
 * really has, so that it can be imported as it is.
 */
export async function GET(): Promise<Response> {
  await requireRole(ADMIN_ONLY, "/admin/products/import");
  const [brand] = await db
    .select({ name: brands.name })
    .from(brands)
    .orderBy(asc(brands.id))
    .limit(1);
  const [category] = await db
    .select({ name: categories.name })
    .from(categories)
    .orderBy(isNotNull(categories.parentId), asc(categories.id))
    .limit(1);

  const keyboard: Row = {
    product_slug: "ban-phim-mau-75",
    price: 1_290_000,
    weight_g: 980,
  };
  const rows: Row[] = [
    {
      ...keyboard,
      product_name: "Bàn phím mẫu 75%",
      brand: brand?.name ?? "Tên thương hiệu",
      category: category?.name ?? "Tên danh mục",
      status: "draft",
      short_description: "Dòng mẫu, sửa lại hoặc xóa trước khi nhập.",
      description: "## Điểm chính\n- Gasket mount\n- Pin 4000 mAh",
      attributes: "layout=75%; connectivity=Bluetooth|2.4GHz; hotswap=Có",
      specs: "Chung > Pin = 4000 mAh; Chung > Vỏ = Nhôm",
      sku: "MAU-75-GY-WH",
      options: "Switch=Gateron Yellow; Màu=Trắng",
      compare_at_price: 1_490_000,
      stock: 12,
    },
    // The product columns are only needed on one row of a product.
    {
      ...keyboard,
      sku: "MAU-75-GY-BK",
      options: "Switch=Gateron Yellow; Màu=Đen",
      stock: 8,
    },
    {
      product_slug: "lot-chuot-mau",
      product_name: "Lót chuột mẫu",
      brand: brand?.name ?? "Tên thương hiệu",
      category: category?.name ?? "Tên danh mục",
      status: "draft",
      short_description: "Sản phẩm một loại: để trống cột options.",
      sku: "MAU-LOT-CHUOT",
      price: 250_000,
      stock: 30,
      weight_g: 400,
    },
  ];
  const lines = [
    csvLine(IMPORT_COLUMNS),
    ...rows.map((row) =>
      csvLine(IMPORT_COLUMNS.map((column) => row[column] ?? null)),
    ),
  ];
  return new Response(CSV_BOM + lines.join(""), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="keyhaus-mau-nhap-san-pham.csv"',
      "Cache-Control": "no-store",
    },
  });
}
