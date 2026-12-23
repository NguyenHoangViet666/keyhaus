import type { Metadata } from "next";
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
import { MissingRecord } from "@/components/admin/missing-record";
import { RowActions } from "@/components/admin/row-actions";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { adjustStockAction } from "@/lib/actions/admin/inventory";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import {
  getStockRow,
  listMovements,
  listStock,
  readInventoryFilters,
  SELLING_FILTERS,
  STOCK_FILTERS,
  type AdminStockRow,
} from "@/lib/data/admin/inventory";
import {
  INVENTORY_REASON_LABELS,
  LOW_STOCK_THRESHOLD,
  MANUAL_REASONS,
} from "@/lib/domain/stock";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { parsePageParam } from "@/lib/ui/pagination";
import { idParam } from "@/lib/validation/admin/lists";

export const metadata: Metadata = {
  title: "Kho",
};

const PATH = "/admin/inventory";

export default function InventoryPage(props: PageProps<"/admin/inventory">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Inventory {...props} />
    </Suspense>
  );
}

/** `?variant=ID` shows the history of one variant instead of the list. */
async function Inventory({ searchParams }: PageProps<"/admin/inventory">) {
  await requireRole(STAFF_ROLES, PATH);
  const params = await searchParams;
  const page = parsePageParam(params.page);
  if (params.variant !== undefined) {
    return <History id={idParam(params.variant)} page={page} />;
  }
  const filters = readInventoryFilters(params);
  const stock = await listStock(filters, page);
  return (
    <AdminPage>
      <AdminHeading title="Kho" />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter value={filters.q} placeholder="Tên sản phẩm hoặc SKU" />
        <SelectFilter
          name="stock"
          label="Tồn kho"
          value={filters.stock}
          options={optionsOf(STOCK_FILTERS)}
        />
        <SelectFilter
          name="selling"
          label="Trạng thái"
          value={filters.selling}
          options={optionsOf(SELLING_FILTERS)}
        />
      </FilterBar>
      <ListResult
        page={stock}
        pathname={PATH}
        filters={filters}
        unit="biến thể"
        empty={{
          title: "Chưa có biến thể nào",
          description: "Kho đếm theo biến thể của từng sản phẩm.",
          action: (
            <Link
              href="/admin/products"
              className={buttonClasses({ variant: "secondary" })}
            >
              Mở danh sách sản phẩm
            </Link>
          ),
        }}
      >
        <Table label="Tồn kho theo biến thể">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Biến thể</TableHeaderCell>
              <TableHeaderCell>SKU</TableHeaderCell>
              <TableHeaderCell numeric>Tồn</TableHeaderCell>
              <TableHeaderCell numeric>Khách chờ</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {stock.items.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="min-w-56">
                  <span className="font-medium">{row.product}</span>
                  <p className="text-xs text-ink-2">
                    {row.variant}
                    {row.selling ? "" : ", không bán"}
                  </p>
                </TableCell>
                <TableCell className="font-mono text-xs whitespace-nowrap">
                  {row.sku}
                </TableCell>
                <TableCell numeric>
                  <StockNumber row={row} />
                </TableCell>
                <TableCell numeric>
                  {row.waiting > 0 ? row.waiting : ""}
                </TableCell>
                <TableCell>
                  <RowActions>
                    <Link
                      href={`${PATH}?variant=${row.id}`}
                      aria-label={`Lịch sử kho ${row.sku}`}
                      className={buttonClasses({
                        variant: "ghost",
                        size: "sm",
                      })}
                    >
                      Lịch sử
                    </Link>
                    <Adjust row={row} />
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

function StockNumber({ row }: { row: AdminStockRow }) {
  return (
    <span className="inline-flex items-center gap-2">
      {row.selling && row.stock <= LOW_STOCK_THRESHOLD ? (
        <Badge tone={row.stock === 0 ? "danger" : "warn"}>
          {row.stock === 0 ? "Hết" : "Sắp hết"}
        </Badge>
      ) : null}
      {row.stock}
    </span>
  );
}

function Adjust({ row }: { row: AdminStockRow }) {
  return (
    <ActionDialog
      trigger="Nhập, điều chỉnh"
      triggerLabel={`Nhập, điều chỉnh kho ${row.sku}`}
      title={`${row.product}, ${row.variant}`}
      description={
        <>
          <span className="font-mono">{row.sku}</span> đang có {row.stock}.
          {row.stock === 0 && row.waiting > 0
            ? ` Có hàng lại thì ${row.waiting} khách đang chờ nhận được email.`
            : ""}
        </>
      }
      action={adjustStockAction}
      hidden={{ variantId: row.id }}
      fields={[
        {
          type: "select",
          name: "reason",
          label: "Lý do",
          required: true,
          half: true,
          defaultValue: "restock",
          options: MANUAL_REASONS.map((reason) => ({
            value: reason,
            label: INVENTORY_REASON_LABELS[reason],
          })),
        },
        {
          type: "number",
          name: "delta",
          label: "Số lượng thêm hoặc bớt",
          required: true,
          signed: true,
          half: true,
          hint: "Ví dụ 20, hoặc -2 khi hàng hỏng.",
        },
        {
          type: "text",
          name: "note",
          label: "Ghi chú",
          maxLength: 255,
          hint: "Bắt buộc khi điều chỉnh. Ví dụ kiểm kho tháng 12.",
        },
      ]}
      submitLabel="Ghi vào kho"
    />
  );
}

async function History({ id, page }: { id: number | null; page: number }) {
  const row = id === null ? null : await getStockRow(id);
  if (!row) {
    return (
      <MissingRecord
        title="Không có biến thể này"
        back={{ href: PATH, label: "Kho" }}
      />
    );
  }
  const movements = await listMovements(row.id, page);
  return (
    <AdminPage>
      <AdminHeading
        crumbs={[{ label: "Kho", href: PATH }]}
        title={`${row.product}, ${row.variant}`}
        description={
          <>
            <span className="font-mono">{row.sku}</span>, đang có {row.stock}
          </>
        }
        actions={<Adjust row={row} />}
      />
      <ListResult
        page={movements}
        pathname={PATH}
        filters={{}}
        scope={{ variant: String(row.id) }}
        unit="lần thay đổi"
        empty={{
          title: "Kho chưa thay đổi lần nào",
          description: "Mỗi lần nhập hàng, bán hay điều chỉnh là một dòng.",
          action: <Adjust row={row} />,
        }}
      >
        <Table label={`Lịch sử kho ${row.sku}`}>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Lúc</TableHeaderCell>
              <TableHeaderCell>Lý do</TableHeaderCell>
              <TableHeaderCell numeric>Thay đổi</TableHeaderCell>
              <TableHeaderCell numeric>Còn lại</TableHeaderCell>
              <TableHeaderCell>Người làm</TableHeaderCell>
              <TableHeaderCell>Ghi chú</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {movements.items.map((movement) => (
              <TableRow key={movement.id}>
                <TableCell className="whitespace-nowrap tabular">
                  {formatDateTimeVN(new Date(movement.at))}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {INVENTORY_REASON_LABELS[movement.reason]}{" "}
                  {movement.source ? (
                    <Link
                      href={movement.source.href}
                      className="inline-block py-1 font-mono text-xs underline underline-offset-4"
                    >
                      {movement.source.code}
                    </Link>
                  ) : null}
                </TableCell>
                <TableCell numeric>
                  {movement.delta > 0 ? "+" : ""}
                  {movement.delta}
                </TableCell>
                <TableCell numeric>{movement.stockAfter}</TableCell>
                <TableCell>{movement.actor ?? "Hệ thống"}</TableCell>
                <TableCell className="min-w-48">{movement.note}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}
