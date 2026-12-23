import type { Metadata } from "next";
import { Suspense } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import type { FieldSpec } from "@/components/admin/fields";
import {
  FilterBar,
  ListResult,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
import { RowActions } from "@/components/admin/row-actions";
import { Badge } from "@/components/ui/badge";
import type { SelectOption } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  deleteCategoryAction,
  saveCategoryAction,
} from "@/lib/actions/admin/taxonomy";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  listCategories,
  parentChoices,
  readCategoryFilters,
  type AdminCategoryRow,
} from "@/lib/data/admin/taxonomy";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Danh mục",
};

const PATH = "/admin/categories";

export default function CategoriesPage(props: PageProps<"/admin/categories">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Categories {...props} />
    </Suspense>
  );
}

const fieldsOf = (
  parents: ReadonlyArray<SelectOption>,
  category?: AdminCategoryRow,
): FieldSpec[] => [
  {
    type: "text",
    name: "name",
    label: "Tên danh mục",
    required: true,
    maxLength: 120,
    defaultValue: category?.name,
  },
  {
    type: "text",
    name: "slug",
    label: "Đường dẫn",
    required: true,
    maxLength: 191,
    mono: true,
    defaultValue: category?.slug,
    hint: category
      ? "Đổi đường dẫn thì link cũ không mở được nữa."
      : "Ví dụ ban-phim-75. Trang danh mục nằm ở /c/ban-phim-75.",
  },
  {
    type: "select",
    name: "parentId",
    label: "Danh mục cha",
    half: true,
    defaultValue: category?.parentId?.toString() ?? "",
    options: [
      { value: "", label: "Không có, danh mục cấp một" },
      ...parents.filter((parent) => parent.value !== String(category?.id)),
    ],
  },
  {
    type: "number",
    name: "sort",
    label: "Thứ tự",
    required: true,
    half: true,
    defaultValue: String(category?.sort ?? 0),
    hint: "Số nhỏ đứng trước.",
  },
  {
    type: "textarea",
    name: "description",
    label: "Mô tả",
    rows: 3,
    maxLength: 500,
    defaultValue: category?.description,
  },
  {
    type: "checkbox",
    name: "isActive",
    label: "Hiện ngoài cửa hàng",
    hint: "Bỏ dấu thì mất khỏi menu và không còn trang riêng. Sản phẩm bên trong vẫn bán.",
    defaultValue: (category?.isActive ?? true) ? "on" : "",
  },
];

async function Categories({ searchParams }: PageProps<"/admin/categories">) {
  await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = readCategoryFilters(params);
  const [page, parents] = await Promise.all([
    listCategories(filters, parsePageParam(params.page)),
    parentChoices(),
  ]);

  const create = (
    <ActionDialog
      trigger="Thêm danh mục"
      variant="primary"
      size="md"
      title="Thêm danh mục"
      action={saveCategoryAction}
      fields={fieldsOf(parents)}
      submitLabel="Tạo danh mục"
    />
  );

  return (
    <AdminPage>
      <AdminHeading
        title="Danh mục"
        description="Hai cấp: danh mục cha và danh mục con."
        actions={create}
      />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter value={filters.q} placeholder="Tên hoặc đường dẫn" />
        <SelectFilter
          name="shown"
          label="Hiển thị"
          value={filters.shown}
          options={[
            { value: "yes", label: "Đang hiện" },
            { value: "no", label: "Đang ẩn" },
          ]}
        />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="danh mục"
        empty={{
          title: "Chưa có danh mục nào",
          description:
            "Sản phẩm nào cũng cần một danh mục, nên tạo danh mục trước.",
          action: create,
        }}
      >
        <Table label="Danh sách danh mục">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Tên</TableHeaderCell>
              <TableHeaderCell>Đường dẫn</TableHeaderCell>
              <TableHeaderCell numeric>Thứ tự</TableHeaderCell>
              <TableHeaderCell numeric>Sản phẩm</TableHeaderCell>
              <TableHeaderCell>Hiển thị</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((category) => (
              <TableRow key={category.id}>
                <TableCell className="min-w-56">
                  {category.parentName ? (
                    <span className="text-ink-2">{category.parentName} › </span>
                  ) : null}
                  <span className="font-medium">{category.name}</span>
                </TableCell>
                <TableCell className="font-mono text-xs whitespace-nowrap">
                  {category.slug}
                </TableCell>
                <TableCell numeric>{category.sort}</TableCell>
                <TableCell numeric>{category.products}</TableCell>
                <TableCell>
                  <Badge tone={category.isActive ? "ok" : "neutral"}>
                    {category.isActive ? "Đang hiện" : "Đang ẩn"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <RowActions>
                    <ActionDialog
                      trigger="Sửa"
                      triggerLabel={`Sửa danh mục ${category.name}`}
                      title={`Sửa ${category.name}`}
                      action={saveCategoryAction}
                      hidden={{ id: category.id }}
                      fields={fieldsOf(parents, category)}
                      submitLabel="Lưu danh mục"
                    />
                    {category.products + category.children === 0 ? (
                      <ActionDialog
                        trigger="Xóa"
                        triggerLabel={`Xóa danh mục ${category.name}`}
                        variant="ghost"
                        title={`Xóa danh mục ${category.name}?`}
                        description="Không khôi phục lại được."
                        action={deleteCategoryAction}
                        hidden={{ id: category.id }}
                        submitLabel="Xóa danh mục"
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
