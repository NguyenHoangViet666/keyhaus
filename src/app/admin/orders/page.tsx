import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminHeading, AdminPage } from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import {
  DayFilter,
  FilterBar,
  ListResult,
  optionsOf,
  SearchFilter,
  SelectFilter,
  usedFilters,
} from "@/components/admin/list-parts";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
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
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import {
  DUE_PER_VIEW,
  listOrders,
  readOrderFilters,
  settleBeforeStaffRead,
} from "@/lib/data/admin/orders";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import { ORDER_STATUS_LABELS } from "@/lib/domain/order-status";
import { paymentStatusLabel } from "@/lib/domain/payments";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = {
  title: "Đơn hàng",
};

const PATH = "/admin/orders";

export default function OrdersPage(props: PageProps<"/admin/orders">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Orders {...props} />
    </Suspense>
  );
}

async function Orders({ searchParams }: PageProps<"/admin/orders">) {
  const user = await requireRole(STAFF_ROLES, PATH);
  const params = await searchParams;
  const filters = readOrderFilters(params);
  await settleBeforeStaffRead({ newest: DUE_PER_VIEW }, new Date());
  const page = await listOrders(filters, parsePageParam(params.page));

  return (
    <AdminPage>
      <AdminHeading
        title="Đơn hàng"
        actions={
          user.role === "admin" && page.total > 0 ? (
            // A plain link: this is a file, not a page to prefetch.
            <a
              href={`/api/admin/export/orders?${new URLSearchParams(usedFilters(filters))}`}
              className={buttonClasses({ variant: "secondary" })}
            >
              Xuất CSV {page.total.toLocaleString("vi-VN")} đơn
            </a>
          ) : null
        }
      />
      <FilterBar pathname={PATH} filters={filters}>
        <SearchFilter
          value={filters.q}
          placeholder="Mã đơn, tên, số điện thoại, email"
        />
        <SelectFilter
          name="status"
          label="Trạng thái"
          value={filters.status}
          options={optionsOf(ORDER_STATUS_LABELS)}
        />
        <SelectFilter
          name="method"
          label="Cách thanh toán"
          value={filters.method}
          options={[
            { value: "cod", label: "COD" },
            { value: "vnpay", label: "VNPay" },
          ]}
        />
        <SelectFilter
          name="payment"
          label="Tiền"
          value={filters.payment}
          options={[
            { value: "refund_due", label: "Cần hoàn tiền" },
            { value: "unpaid", label: "Chưa thanh toán" },
            { value: "paid", label: "Đã thanh toán" },
            { value: "refunded", label: "Đã hoàn tiền" },
            { value: "failed", label: "Thanh toán lỗi" },
          ]}
        />
        <DayFilter name="from" label="Đặt từ ngày" value={filters.from} />
        <DayFilter name="to" label="Đến ngày" value={filters.to} />
      </FilterBar>

      <ListResult
        page={page}
        pathname={PATH}
        filters={filters}
        unit="đơn"
        empty={{
          title: "Chưa có đơn hàng nào",
          description: "Khách đặt hàng xong, đơn hiện ở đây để xác nhận.",
          action: (
            <Link href="/" className={buttonClasses({ variant: "secondary" })}>
              Mở cửa hàng
            </Link>
          ),
        }}
      >
        <Table label="Danh sách đơn hàng">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Mã đơn</TableHeaderCell>
              <TableHeaderCell>Người nhận</TableHeaderCell>
              <TableHeaderCell>Trạng thái</TableHeaderCell>
              <TableHeaderCell>Thanh toán</TableHeaderCell>
              <TableHeaderCell numeric>Số món</TableHeaderCell>
              <TableHeaderCell numeric>Tổng</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.items.map((order) => (
              <TableRow key={order.code}>
                <TableCell>
                  <Link
                    href={`${PATH}/${order.code}`}
                    className="inline-block py-0.5 font-mono font-medium whitespace-nowrap underline-offset-4 hover:underline"
                  >
                    {order.code}
                  </Link>
                  <p className="font-mono text-xs whitespace-nowrap text-ink-2">
                    {formatDateTimeVN(new Date(order.placedAt))}
                  </p>
                </TableCell>
                <TableCell className="min-w-40">
                  {order.customer}
                  <p className="font-mono text-xs text-ink-2">{order.phone}</p>
                </TableCell>
                <TableCell>
                  <OrderStatusBadge status={order.status} />
                </TableCell>
                <TableCell>
                  <span className="whitespace-nowrap">
                    {order.paymentMethod === "cod" ? "COD" : "VNPay"}
                  </span>
                  {order.refundDue ? (
                    <Badge tone="warn" className="ml-2">
                      Cần hoàn tiền
                    </Badge>
                  ) : (
                    <p className="text-xs whitespace-nowrap text-ink-2">
                      {paymentStatusLabel(order)}
                    </p>
                  )}
                </TableCell>
                <TableCell numeric>{order.units}</TableCell>
                <TableCell numeric>{formatVnd(order.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListResult>
    </AdminPage>
  );
}
