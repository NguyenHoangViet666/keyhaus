import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import {
  AdminHeading,
  AdminPage,
  AdminPanel,
} from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { ImportForm } from "@/components/admin/import-form";
import { buttonClasses } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { PRODUCT_ATTRIBUTE_KEYS } from "@/lib/domain/enums";
import {
  IMPORT_MAX_ROWS,
  type ImportColumn,
} from "@/lib/domain/product-import";

export const metadata: Metadata = {
  title: "Nhập sản phẩm từ CSV",
};

export default function ImportPage() {
  return (
    <Suspense fallback={<AdminSkeleton shape="form" />}>
      <Import />
    </Suspense>
  );
}

const COLUMNS: ReadonlyArray<[ImportColumn, string, ReactNode]> = [
  [
    "product_slug",
    "Bắt buộc",
    "Đường dẫn sản phẩm. Các dòng cùng product_slug là biến thể của một sản phẩm. Đã có thì cập nhật, chưa có thì tạo mới.",
  ],
  ["product_name", "Sản phẩm mới", "Tên sản phẩm."],
  ["brand", "Sản phẩm mới", "Tên hoặc đường dẫn thương hiệu đã có."],
  ["category", "Sản phẩm mới", "Tên hoặc đường dẫn danh mục đã có."],
  [
    "status",
    "",
    "draft, active hoặc archived. Sản phẩm mới mặc định là draft.",
  ],
  ["short_description", "", "Mô tả ngắn, tối đa 300 ký tự."],
  ["description", "", "Mô tả dài, viết bằng Markdown."],
  [
    "attributes",
    "",
    `Ví dụ layout=75%; connectivity=Bluetooth|2.4GHz. Dùng được: ${PRODUCT_ATTRIBUTE_KEYS.join(", ")}.`,
  ],
  ["specs", "", "Ví dụ Chung > Pin = 4000 mAh; Chung > Vỏ = Nhôm."],
  ["sku", "Bắt buộc", "Mã biến thể, không trùng trong cả cửa hàng."],
  [
    "options",
    "",
    "Ví dụ Switch=Gateron Yellow; Màu=Trắng. Để trống nếu sản phẩm chỉ có một loại.",
  ],
  ["price", "Bắt buộc", "Giá bán, số nguyên."],
  [
    "compare_at_price",
    "",
    "Giá gạch ngang, phải cao hơn giá bán. Ghi 0 để bỏ.",
  ],
  [
    "stock",
    "",
    "Số lượng đang có trong kho. Để trống thì giữ nguyên tồn hiện tại.",
  ],
  ["weight_g", "Biến thể mới", "Khối lượng, gram."],
];

async function Import() {
  await requireRole(ADMIN_ONLY, "/admin/products/import");
  return (
    <AdminPage>
      <AdminHeading
        crumbs={[{ label: "Sản phẩm", href: "/admin/products" }]}
        title="Nhập từ CSV"
        description={`Mỗi dòng một biến thể, tối đa ${IMPORT_MAX_ROWS.toLocaleString("vi-VN")} dòng. Với sản phẩm đã có, ô để trống nghĩa là giữ nguyên.`}
        actions={
          // A plain link: this is a file, not a page to prefetch.
          <a
            href="/api/admin/import/sample"
            download
            className={buttonClasses({ variant: "secondary" })}
          >
            Tải file mẫu
          </a>
        }
      />
      <ImportForm />
      <AdminPanel title="Các cột">
        <Table label="Các cột của file CSV">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Cột</TableHeaderCell>
              <TableHeaderCell>Bắt buộc với</TableHeaderCell>
              <TableHeaderCell>Ghi gì</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {COLUMNS.map(([name, required, text]) => (
              <TableRow key={name}>
                <TableCell className="font-mono text-xs">{name}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {required === "Bắt buộc" ? "Mọi dòng" : required}
                </TableCell>
                <TableCell className="min-w-72">{text}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AdminPanel>
    </AdminPage>
  );
}
