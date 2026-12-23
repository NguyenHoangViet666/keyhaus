import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import type { FieldSpec } from "@/components/admin/fields";
import {
  FilterBar,
  ListResult,
  SearchFilter,
} from "@/components/admin/list-parts";
import { RowActions } from "@/components/admin/row-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  deleteBrandAction,
  saveBrandAction,
} from "@/lib/actions/admin/taxonomy";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { listBrands, type AdminBrandRow } from "@/lib/data/admin/taxonomy";
import { parsePageParam } from "@/lib/ui/pagination";
import { textParam } from "@/lib/validation/admin/lists";

export const metadata: Metadata = {
  title: "Thương hiệu",
};

const PATH = "/admin/brands";

export default function BrandsPage(props: PageProps<"/admin/brands">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Brands {...props} />
    </Suspense>
  );
}

const fieldsOf = (brand?: AdminBrandRow): FieldSpec[] => [
  {
    type: "text",
    name: "name",
    label: "Tên thương hiệu",
    required: true,
    maxLength: 120,
    defaultValue: brand?.name,
  },
  {
    type: "text",
    name: "slug",
    label: "Đường dẫn",
    required: true,
    maxLength: 191,
    mono: true,
    defaultValue: brand?.slug,
    hint: brand
      ? "Đổi đường dẫn thì link cũ không mở được nữa."
      : "Ví dụ nordkey. Trang thương hiệu nằm ở /brands/nordkey.",
  },
  {
    type: "textarea",
    name: "description",
    label: "Giới thiệu",
    rows: 3,
    maxLength: 500,
    defaultValue: brand?.description,
  },
  {
    type: "image",
    name: "logoUrl",
    label: "Logo",
    defaultValue: brand?.logoUrl ?? "",
  },
];

async function Brands({ searchParams }: PageProps<"/admin/brands">) {
  await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = { q: textParam(params.q) };
  const page = await listBrands(filters.q, parsePageParam(params.page));

  const create = (
    <ActionDialog
      trigger="Thêm thương hiệu"
      variant="primary"
      size="md"
      title="Thêm thương hiệu"
      action={saveBrandAction}
      fields={fieldsOf()}
      submitLabel="Tạo thương hiệu"
    />
  );

  return (
    <AdminPage>
      <AdminHeading title="Thương hiệu" actions={create} />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter value={filters.q} placeholder="Tên hoặc đường dẫn" />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="thương hiệu"
        empty={{
          title: "Chưa có thương hiệu nào",
          description:
            "Sản phẩm nào cũng cần một thương hiệu, nên tạo thương hiệu trước.",
          action: create,
        }}
      >
        <Table label="Danh sách thương hiệu">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Tên</TableHeaderCell>
              <TableHeaderCell>Đường dẫn</TableHeaderCell>
              <TableHeaderCell numeric>Sản phẩm</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((brand) => (
              <TableRow key={brand.id}>
                <TableCell className="min-w-64">
                  <div className="flex items-center gap-3">
                    {brand.logoUrl ? (
                      <Image
                        src={brand.logoUrl}
                        alt=""
                        width={64}
                        height={32}
                        className="h-8 w-16 border border-rule bg-photo object-contain"
                      />
                    ) : null}
                    <span className="font-medium">{brand.name}</span>
                  </div>
                  <p className="line-clamp-2 max-w-xl text-xs text-ink-2">
                    {brand.description}
                  </p>
                </TableCell>
                <TableCell className="font-mono text-xs whitespace-nowrap">
                  {brand.slug}
                </TableCell>
                <TableCell numeric>{brand.products}</TableCell>
                <TableCell>
                  <RowActions>
                    <ActionDialog
                      trigger="Sửa"
                      triggerLabel={`Sửa thương hiệu ${brand.name}`}
                      title={`Sửa ${brand.name}`}
                      action={saveBrandAction}
                      hidden={{ id: brand.id }}
                      fields={fieldsOf(brand)}
                      submitLabel="Lưu thương hiệu"
                    />
                    {brand.products === 0 ? (
                      <ActionDialog
                        trigger="Xóa"
                        triggerLabel={`Xóa thương hiệu ${brand.name}`}
                        variant="ghost"
                        title={`Xóa thương hiệu ${brand.name}?`}
                        description="Không khôi phục lại được."
                        action={deleteBrandAction}
                        hidden={{ id: brand.id }}
                        submitLabel="Xóa thương hiệu"
                        danger
                      />
                    ) : null}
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
