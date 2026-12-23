import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import {
  AdminHeading,
  AdminPage,
  AdminPanel,
} from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { DeleteFlashSale } from "@/components/admin/delete-flash-sale";
import { FlashSaleDialog } from "@/components/admin/flash-sale-dialog";
import { FilterBar, SearchFilter } from "@/components/admin/list-parts";
import { MissingRecord } from "@/components/admin/missing-record";
import { PhaseBadge, WindowText } from "@/components/admin/phase";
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
  removeFlashItemAction,
  saveFlashItemAction,
  switchFlashSaleAction,
} from "@/lib/actions/admin/marketing";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  CANDIDATE_LIMIT,
  findFlashCandidates,
  getFlashSale,
  type AdminFlashItem,
  type AdminFlashSaleDTO,
  type FlashCandidate,
} from "@/lib/data/admin/marketing";
import { formatVnd } from "@/lib/domain/money";
import { idParam, textParam } from "@/lib/validation/admin/lists";

export const metadata: Metadata = {
  title: "Flash sale",
};

const LIST = "/admin/flash-sales";

export default function FlashSalePage(
  props: PageProps<"/admin/flash-sales/[id]">,
) {
  return (
    <Suspense fallback={<AdminSkeleton shape="detail" />}>
      <FlashSale {...props} />
    </Suspense>
  );
}

async function FlashSale({
  params,
  searchParams,
}: PageProps<"/admin/flash-sales/[id]">) {
  await requireRole(ADMIN_ONLY, LIST);
  const id = idParam((await params).id);
  const sale = id === null ? null : await getFlashSale(id, new Date());
  if (!sale) {
    return (
      <MissingRecord
        title="Không có flash sale này"
        back={{ href: LIST, label: "Danh sách flash sale" }}
      />
    );
  }
  const q = textParam((await searchParams).q);
  const open = sale.phase !== "ended";
  const candidates = open
    ? await findFlashCandidates(
        q,
        sale.items.map((item) => item.variantId),
      )
    : [];

  return (
    <AdminPage>
      <AdminHeading
        crumbs={[{ label: "Flash sale", href: LIST }]}
        title={sale.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <PhaseBadge phase={sale.phase} />
            <WindowText startsAt={sale.startsAt} endsAt={sale.endsAt} />
          </span>
        }
        actions={
          open ? (
            <>
              <FlashSaleDialog sale={sale} />
              <Switch sale={sale} />
            </>
          ) : null
        }
      />
      {open ? null : (
        <p className="text-sm text-ink-2">
          Flash sale đã kết thúc nên chỉ xem được. Muốn chạy lại thì tạo cái
          mới.
        </p>
      )}
      <AdminPanel title="Sản phẩm trong flash sale">
        {sale.items.length === 0 ? (
          <p className="text-sm text-ink-2">
            {open
              ? "Chưa có sản phẩm nào. Tìm ở dưới rồi thêm vào."
              : "Không có sản phẩm nào."}
          </p>
        ) : (
          <ItemTable sale={sale} open={open} />
        )}
      </AdminPanel>

      {open ? (
        <AdminPanel title="Thêm sản phẩm">
          <div className="flex min-w-0 flex-col gap-4">
            <FilterBar pathname={`${LIST}/${sale.id}`} filters={{ q }}>
              <SearchFilter
                value={q}
                label="Tìm biến thể đang bán"
                placeholder="Tên sản phẩm hoặc SKU"
              />
            </FilterBar>
            {q === "" ? null : candidates.length === 0 ? (
              <p className="text-sm text-ink-2" role="status">
                Không có biến thể nào khớp, hoặc đã nằm trong flash sale này.
              </p>
            ) : (
              <CandidateTable saleId={sale.id} candidates={candidates} />
            )}
          </div>
        </AdminPanel>
      ) : null}

      {open && !sale.items.some((item) => item.bought) ? (
        <AdminPanel title="Xóa flash sale">
          <DeleteFlashSale id={sale.id} name={sale.name} />
        </AdminPanel>
      ) : null}
    </AdminPage>
  );
}

function Switch({ sale }: { sale: AdminFlashSaleDTO }) {
  return sale.isActive ? (
    <ActionDialog
      trigger="Tắt"
      size="md"
      title={`Tắt ${sale.name}?`}
      description="Giá về như thường ngay. Đơn đã đặt giữ nguyên giá đã mua."
      action={switchFlashSaleAction}
      hidden={{ id: sale.id }}
      submitLabel="Tắt flash sale"
      danger
    />
  ) : (
    <ActionDialog
      trigger="Bật"
      variant="primary"
      size="md"
      title={`Bật ${sale.name}?`}
      description="Khách thấy ngoài cửa hàng ngay, giá đổi khi tới giờ bắt đầu."
      action={switchFlashSaleAction}
      hidden={{ id: sale.id, isActive: "on" }}
      submitLabel="Bật flash sale"
    />
  );
}

function ItemDialog({
  saleId,
  variant,
  item,
}: {
  saleId: number;
  variant: FlashCandidate;
  item?: AdminFlashItem;
}) {
  return (
    <ActionDialog
      trigger={item ? "Sửa" : "Thêm"}
      triggerLabel={`${item ? "Sửa" : "Thêm"} ${variant.sku}`}
      title={`${variant.product}, ${variant.variant}`}
      description={`Giá đang bán ${formatVnd(variant.price)}, trong kho còn ${variant.stock}.`}
      action={saveFlashItemAction}
      hidden={{ flashSaleId: saleId, variantId: variant.variantId }}
      fields={[
        {
          type: "number",
          name: "salePrice",
          label: "Giá flash sale",
          required: true,
          half: true,
          defaultValue: item ? String(item.salePrice) : "",
        },
        {
          type: "number",
          name: "quota",
          label: "Số suất",
          required: true,
          half: true,
          defaultValue: item ? String(item.quota) : "",
          hint: item
            ? `Đã bán ${item.sold}.`
            : "Hết suất thì tự về giá thường.",
        },
      ]}
      submitLabel={item ? "Lưu" : "Thêm vào flash sale"}
    />
  );
}

function ItemTable({ sale, open }: { sale: AdminFlashSaleDTO; open: boolean }) {
  return (
    <Table label="Sản phẩm trong flash sale">
      <TableHead>
        <TableRow>
          <TableHeaderCell>Biến thể</TableHeaderCell>
          <TableHeaderCell numeric>Giá thường</TableHeaderCell>
          <TableHeaderCell numeric>Giá flash sale</TableHeaderCell>
          <TableHeaderCell numeric>Đã bán</TableHeaderCell>
          <TableHeaderCell numeric>Tồn</TableHeaderCell>
          {open ? (
            <TableHeaderCell>
              <span className="sr-only">Thao tác</span>
            </TableHeaderCell>
          ) : null}
        </TableRow>
      </TableHead>
      <TableBody>
        {sale.items.map((item) => (
          <TableRow key={item.variantId}>
            <TableCell className="min-w-56">
              <Link
                href={`/admin/products/${item.productId}`}
                className="inline-block py-0.5 font-medium underline-offset-4 hover:underline"
              >
                {item.product}
              </Link>
              <p className="text-xs text-ink-2">
                {item.variant}, <span className="font-mono">{item.sku}</span>
                {item.selling ? "" : ", đang ngừng bán nên khách không thấy"}
              </p>
            </TableCell>
            <TableCell numeric>{formatVnd(item.price)}</TableCell>
            <TableCell numeric>{formatVnd(item.salePrice)}</TableCell>
            <TableCell numeric>
              {item.sold}/{item.quota}
            </TableCell>
            <TableCell numeric>{item.stock}</TableCell>
            {open ? (
              <TableCell>
                <RowActions>
                  <ItemDialog saleId={sale.id} variant={item} item={item} />
                  {item.bought ? null : (
                    <ActionDialog
                      trigger="Bỏ ra"
                      triggerLabel={`Bỏ ra khỏi flash sale: ${item.sku}`}
                      variant="ghost"
                      title={`Bỏ ${item.sku} khỏi flash sale?`}
                      action={removeFlashItemAction}
                      hidden={{
                        flashSaleId: sale.id,
                        variantId: item.variantId,
                      }}
                      submitLabel="Bỏ ra"
                      danger
                    />
                  )}
                </RowActions>
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function CandidateTable({
  saleId,
  candidates,
}: {
  saleId: number;
  candidates: FlashCandidate[];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Table label="Biến thể tìm thấy">
        <TableHead>
          <TableRow>
            <TableHeaderCell>Biến thể</TableHeaderCell>
            <TableHeaderCell numeric>Giá đang bán</TableHeaderCell>
            <TableHeaderCell numeric>Tồn</TableHeaderCell>
            <TableHeaderCell>
              <span className="sr-only">Thao tác</span>
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {candidates.map((variant) => (
            <TableRow key={variant.variantId}>
              <TableCell className="min-w-56">
                <span className="font-medium">{variant.product}</span>
                <p className="text-xs text-ink-2">
                  {variant.variant},{" "}
                  <span className="font-mono">{variant.sku}</span>
                </p>
              </TableCell>
              <TableCell numeric>{formatVnd(variant.price)}</TableCell>
              <TableCell numeric>{variant.stock}</TableCell>
              <TableCell>
                <RowActions>
                  <ItemDialog saleId={saleId} variant={variant} />
                </RowActions>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {candidates.length === CANDIDATE_LIMIT ? (
        <p className="text-xs text-ink-2">
          Chỉ hiện {CANDIDATE_LIMIT} biến thể đầu tiên. Gõ thêm để thu hẹp.
        </p>
      ) : null}
    </div>
  );
}
