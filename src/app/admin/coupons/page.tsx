import type { Metadata } from "next";
import { Suspense } from "react";

import { ActionDialog } from "@/components/admin/action-dialog";
import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import type { FieldSpec } from "@/components/admin/fields";
import {
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/list-parts";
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
  deleteCouponAction,
  saveCouponAction,
} from "@/lib/actions/admin/marketing";
import { requireRole } from "@/lib/auth/dal";
import { ADMIN_ONLY } from "@/lib/auth/types";
import {
  listCoupons,
  readCouponFilters,
  type AdminCouponRow,
} from "@/lib/data/admin/marketing";
import { COUPON_TYPE_LABELS, describeCoupon } from "@/lib/domain/coupon";
import { DAY_MS, toVnInput } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import { PHASE_LABELS } from "@/lib/domain/schedule";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Coupon",
};

const PATH = "/admin/coupons";

export default function CouponsPage(props: PageProps<"/admin/coupons">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Coupons {...props} />
    </Suspense>
  );
}

const fieldsOf = (now: Date, coupon?: AdminCouponRow): FieldSpec[] => [
  {
    type: "text",
    name: "code",
    label: "Mã",
    required: true,
    maxLength: 40,
    mono: true,
    half: true,
    defaultValue: coupon?.code,
    hint: "Khách gõ chữ thường cũng được.",
  },
  {
    type: "select",
    name: "type",
    label: "Loại",
    required: true,
    half: true,
    defaultValue: coupon?.type ?? "percent",
    options: optionsOf(COUPON_TYPE_LABELS),
  },
  {
    type: "number",
    name: "value",
    label: "Mức giảm",
    half: true,
    defaultValue:
      coupon && coupon.type !== "free_shipping" ? String(coupon.value) : "",
    hint: "Ghi 10 nếu là phần trăm, 50000 nếu là số tiền. Miễn phí giao hàng thì để trống.",
  },
  {
    type: "number",
    name: "maxDiscount",
    label: "Giảm tối đa",
    half: true,
    defaultValue: coupon?.maxDiscount?.toString() ?? "",
    hint: "Chỉ dùng cho mã phần trăm. Để trống nếu không giới hạn.",
  },
  {
    type: "number",
    name: "minSubtotal",
    label: "Đơn tối thiểu",
    half: true,
    defaultValue: String(coupon?.minSubtotal ?? 0),
  },
  {
    type: "number",
    name: "usageLimit",
    label: "Tổng lượt dùng",
    half: true,
    defaultValue: coupon?.usageLimit?.toString() ?? "",
    hint: "Để trống nếu không giới hạn.",
  },
  {
    type: "number",
    name: "perUserLimit",
    label: "Lượt mỗi khách",
    required: true,
    half: true,
    defaultValue: String(coupon?.perUserLimit ?? 1),
  },
  {
    type: "text",
    name: "description",
    label: "Ghi chú nội bộ",
    maxLength: 200,
    half: true,
    defaultValue: coupon?.description,
  },
  {
    type: "datetime",
    name: "startsAt",
    label: "Bắt đầu",
    required: true,
    half: true,
    defaultValue: toVnInput(new Date(coupon?.startsAt ?? now)),
  },
  {
    type: "datetime",
    name: "endsAt",
    label: "Kết thúc",
    required: true,
    half: true,
    defaultValue: toVnInput(
      new Date(coupon?.endsAt ?? now.getTime() + 30 * DAY_MS),
    ),
  },
  {
    type: "checkbox",
    name: "appliesToFlashSale",
    label: "Tính cả hàng flash sale",
    hint: "Không chọn thì mã bỏ qua phần tiền của hàng flash sale.",
    defaultValue: coupon?.appliesToFlashSale ? "on" : "",
  },
  {
    type: "checkbox",
    name: "isActive",
    label: "Đang bật",
    defaultValue: (coupon?.isActive ?? true) ? "on" : "",
  },
];

async function Coupons({ searchParams }: PageProps<"/admin/coupons">) {
  await requireRole(ADMIN_ONLY, PATH);
  const params = await searchParams;
  const filters = readCouponFilters(params);
  const now = new Date();
  const page = await listCoupons(filters, parsePageParam(params.page), now);

  const create = (
    <ActionDialog
      trigger="Tạo coupon"
      variant="primary"
      size="md"
      title="Tạo coupon"
      action={saveCouponAction}
      fields={fieldsOf(now)}
      submitLabel="Tạo coupon"
      wide
    />
  );

  return (
    <AdminPage>
      <AdminHeading title="Coupon" actions={create} />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter value={filters.q} placeholder="Mã hoặc ghi chú" />
        <SelectFilter
          name="phase"
          label="Trạng thái"
          value={filters.phase}
          options={optionsOf(PHASE_LABELS)}
        />
        <SelectFilter
          name="type"
          label="Loại"
          value={filters.type}
          options={optionsOf(COUPON_TYPE_LABELS)}
        />
      </FilterBar>
      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="coupon"
        empty={{
          title: "Chưa có coupon nào",
          description: "Khách nhập mã ở giỏ hàng hoặc ở trang thanh toán.",
          action: create,
        }}
      >
        <Table label="Danh sách coupon">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Mã</TableHeaderCell>
              <TableHeaderCell>Ưu đãi</TableHeaderCell>
              <TableHeaderCell numeric>Đã dùng</TableHeaderCell>
              <TableHeaderCell>Thời gian</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Thao tác</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((coupon) => (
              <TableRow key={coupon.id}>
                <TableCell>
                  <span className="font-mono font-medium">{coupon.code}</span>
                  <p className="text-xs text-ink-2">{coupon.description}</p>
                </TableCell>
                <TableCell className="min-w-56">
                  {describeCoupon(coupon)}
                  <p className="text-xs text-ink-2">
                    {coupon.minSubtotal > 0
                      ? `Đơn từ ${formatVnd(coupon.minSubtotal)}, `
                      : ""}
                    mỗi khách {coupon.perUserLimit} lượt
                    {coupon.appliesToFlashSale ? ", cả hàng flash sale" : ""}
                  </p>
                </TableCell>
                <TableCell numeric>
                  {coupon.usedCount}
                  {coupon.usageLimit === null ? "" : `/${coupon.usageLimit}`}
                </TableCell>
                <TableCell>
                  <WindowText
                    startsAt={coupon.startsAt}
                    endsAt={coupon.endsAt}
                  />
                </TableCell>
                <TableCell>
                  <PhaseBadge phase={coupon.phase} />
                </TableCell>
                <TableCell>
                  <RowActions>
                    <ActionDialog
                      trigger="Sửa"
                      triggerLabel={`Sửa coupon ${coupon.code}`}
                      title={`Sửa ${coupon.code}`}
                      action={saveCouponAction}
                      hidden={{ id: coupon.id }}
                      fields={fieldsOf(now, coupon)}
                      submitLabel="Lưu coupon"
                      wide
                    />
                    {coupon.usedCount === 0 ? (
                      <ActionDialog
                        trigger="Xóa"
                        triggerLabel={`Xóa coupon ${coupon.code}`}
                        variant="ghost"
                        title={`Xóa ${coupon.code}?`}
                        description="Không khôi phục lại được. Muốn tạm dừng thì chỉ cần tắt mã."
                        action={deleteCouponAction}
                        hidden={{ id: coupon.id }}
                        submitLabel="Xóa coupon"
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
