import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import {
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
import { ProductStatusBadge } from "@/components/admin/product-status-badge";
import { RowActions } from "@/components/admin/row-actions";
import { buttonClasses } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { setProductStatusAction } from "@/lib/actions/admin/products";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  brandChoices,
  categoryChoices,
  listProducts,
  readProductFilters,
} from "@/lib/data/admin/products";
import { formatVnd } from "@/lib/domain/money";
import { PRODUCT_STATUS_LABELS } from "@/lib/domain/product-rules";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Sản phẩm",
};

const PATH = "/admin/products";

export default function ProductsPage(props: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Products {...props} />
    </Suspense>
  );
}

async function Products({ searchParams }: PageProps<"/admin/products">) {
  await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = readProductFilters(params);
  const [page, categories, brands] = await Promise.all([
    listProducts(filters, parsePageParam(params.page)),
    categoryChoices(),
    brandChoices(),
  ]);

  const create = (
    <>
      <Link
        href={`${PATH}/import`}
        className={buttonClasses({ variant: "secondary" })}
      >
        Nhập từ CSV
      </Link>
      <Link href={`${PATH}/new`} className={buttonClasses()}>
        Thêm sản phẩm
      </Link>
    </>
  );

  return (
    <AdminPage>
      <AdminHeading title="Sản phẩm" actions={create} />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter value={filters.q} placeholder="Tên, SKU, đường dẫn" />
        <SelectFilter
          name="status"
          label="Trạng thái"
          value={filters.status}
          options={optionsOf(PRODUCT_STATUS_LABELS)}
        />
        <SelectFilter
          name="category"
          label="Danh mục"
          value={filters.category}
          options={categories}
        />
        <SelectFilter
          name="brand"
          label="Thương hiệu"
          value={filters.brand}
          options={brands}
        />
      </FilterBar>

      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="sản phẩm"
        empty={{
          title: "Chưa có sản phẩm nào",
          description:
            "Thêm từng sản phẩm, hoặc nhập nhiều cái một lần từ file CSV.",
          action: create,
        }}
      >
        <Table label="Danh sách sản phẩm">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Sản phẩm</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
              <TableHeaderCell numeric>Giá</TableHeaderCell>
              <TableHeaderCell numeric>Biến thể</TableHeaderCell>
              <TableHeaderCell numeric>Tồn</TableHeaderCell>
              <TableHeaderCell numeric>Đã bán</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((product) => (
              <TableRow key={product.id}>
                <TableCell className="min-w-72">
                  <div className="flex items-center gap-3">
                    {product.image ? (
                      <Image
                        src={product.image}
                        alt=""
                        width={64}
                        height={48}
                        className="h-12 w-16 shrink-0 border border-rule bg-photo object-contain"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="h-12 w-16 shrink-0 border border-rule bg-paper-2"
                      />
                    )}
                    <div className="min-w-0">
                      <Link
                        href={`${PATH}/${product.id}`}
                        className="inline-block py-0.5 font-medium underline-offset-4 hover:underline"
                      >
                        {product.name}
                      </Link>
                      <p className="text-xs text-ink-2">
                        {product.brand}, {product.category}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <ProductStatusBadge status={product.status} />
                </TableCell>
                <TableCell numeric>
                  {formatVnd(product.minPrice)}
                  {product.maxPrice > product.minPrice ? (
                    <p className="text-xs text-ink-2">
                      đến {formatVnd(product.maxPrice)}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell numeric>
                  {product.activeVariants === product.variants
                    ? product.variants
                    : `${product.activeVariants}/${product.variants}`}
                </TableCell>
                <TableCell numeric>{product.stock}</TableCell>
                <TableCell numeric>{product.soldCount}</TableCell>
                <TableCell>
                  <RowActions>
                    {product.status === "active" ? (
                      <ActionDialog
                        trigger="Ngừng bán"
                        triggerLabel={`Ngừng bán ${product.name}`}
                        variant="ghost"
                        title={`Ngừng bán ${product.name}?`}
                        description="Sản phẩm biến khỏi cửa hàng ngay. Đơn đã đặt không bị ảnh hưởng, và bán lại lúc nào cũng được."
                        action={setProductStatusAction}
                        hidden={{ id: product.id, status: "archived" }}
                        submitLabel="Ngừng bán"
                      />
                    ) : (
                      <ActionDialog
                        trigger="Mở bán"
                        triggerLabel={`Mở bán ${product.name}`}
                        variant="ghost"
                        title={`Mở bán ${product.name}?`}
                        description="Sản phẩm hiện ngoài cửa hàng ngay."
                        action={setProductStatusAction}
                        hidden={{ id: product.id, status: "active" }}
                        submitLabel="Mở bán"
                      />
                    )}
                  </RowActions>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}
