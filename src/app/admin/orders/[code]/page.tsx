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
import { MissingRecord } from "@/components/admin/missing-record";
import { OrderSteps, TRACKING_FIELDS } from "@/components/admin/order-steps";
import { ReturnStatusBadge } from "@/components/after-sales/return-status-badge";
import { OrderAmounts } from "@/components/orders/order-amounts";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { productHref } from "@/components/shop/nav-data";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  changeTrackingAction,
  markRefundedAction,
} from "@/lib/actions/admin/orders";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import {
  getAdminOrder,
  settleBeforeStaffRead,
  type AdminOrderDTO,
} from "@/lib/data/admin/orders";
import { addressLine } from "@/lib/domain/addresses";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/domain/order-status";
import { paymentStatusLabel } from "@/lib/domain/payments";
import { formatPoints } from "@/lib/domain/points";

export const metadata: Metadata = {
  title: "Chi tiết đơn hàng",
};

const CRUMBS = [{ label: "Đơn hàng", href: "/admin/orders" }];

export default function OrderPage(props: PageProps<"/admin/orders/[code]">) {
  return (
    <Suspense fallback={<AdminSkeleton shape="detail" />}>
      <Order {...props} />
    </Suspense>
  );
}

async function Order({ params }: PageProps<"/admin/orders/[code]">) {
  const user = await requireRole(STAFF_ROLES, "/admin/orders");
  const { code } = await params;
  await settleBeforeStaffRead({ code }, new Date());
  const order = await getAdminOrder(code);
  if (!order) {
    return (
      <MissingRecord
        title="Không có đơn hàng này"
        back={{ href: "/admin/orders", label: "Danh sách đơn" }}
      />
    );
  }
  const { ship, customer } = order;
  const refundDue = order.payments.filter((payment) => payment.refundDue);

  return (
    <AdminPage>
      <AdminHeading
        crumbs={CRUMBS}
        title={order.code}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <span>Đặt lúc {formatDateTimeVN(new Date(order.placedAt))}</span>
          </span>
        }
      />

      {refundDue.length > 0 ? (
        <Alert tone="danger" title="Shop đang giữ tiền phải hoàn cho khách">
          {refundDue.map((payment) => formatVnd(payment.amount)).join(" và ")}{" "}
          {order.status === "cancelled"
            ? "đã thanh toán cho đơn bị hủy."
            : "là khoản thanh toán thừa của đơn này."}{" "}
          Hoàn trong trang quản lý của VNPay rồi bấm Đã hoàn tiền ở mục Giao
          dịch VNPay.
        </Alert>
      ) : null}

      <AdminPanel title="Bước tiếp theo">
        <OrderSteps
          order={{
            code: order.code,
            status: order.status,
            paid: order.paymentStatus === "paid",
          }}
          role={user.role}
        />
      </AdminPanel>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <AdminPanel title="Hàng trong đơn">
            <OrderLines items={order.items} />
          </AdminPanel>
          {order.payments.length > 0 ? (
            <AdminPanel title="Giao dịch VNPay">
              <Payments code={order.code} payments={order.payments} />
            </AdminPanel>
          ) : null}
          <AdminPanel title="Diễn biến">
            <Events events={order.events} />
          </AdminPanel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <AdminPanel title="Tiền">
            <OrderAmounts order={order} />
            <p className="mt-4 border-t border-rule pt-3 text-sm leading-6">
              {PAYMENT_METHOD_LABELS[order.paymentMethod]}
              <br />
              <span className="text-ink-2">{paymentStatusLabel(order)}</span>
              <br />
              <span className="text-ink-2">
                Khách tích {formatPoints(order.pointsEarned)} khi giao xong
              </span>
            </p>
          </AdminPanel>

          <AdminPanel title="Giao hàng">
            <dl className="flex flex-col gap-3 text-sm leading-6">
              <Info label="Người nhận">
                {ship.name}, <span className="font-mono">{ship.phone}</span>
                <br />
                {addressLine(ship)}
              </Info>
              <Info label="Tài khoản">
                {customer.fullName}
                <br />
                <span className="break-all text-ink-2">{customer.email}</span>
              </Info>
              {order.note ? (
                <Info label="Ghi chú của khách">
                  <span className="break-words whitespace-pre-line">
                    {order.note}
                  </span>
                </Info>
              ) : null}
              {order.trackingCode ? (
                <Info label="Mã vận đơn">
                  <span className="font-mono break-all">
                    {order.trackingCode}
                  </span>
                  {order.carrier ? `, ${order.carrier}` : ""}
                  {order.status === "shipping" ? (
                    <div className="mt-2">
                      <ActionDialog
                        trigger="Sửa mã vận đơn"
                        title="Sửa mã vận đơn"
                        description="Mã mới hiện trong trang đơn hàng của khách. Khách không nhận thêm email."
                        action={changeTrackingAction}
                        hidden={{ code: order.code }}
                        fields={TRACKING_FIELDS.map((field) => ({
                          ...field,
                          defaultValue:
                            (field.name === "carrier"
                              ? order.carrier
                              : order.trackingCode) ?? "",
                        }))}
                        submitLabel="Lưu mã vận đơn"
                      />
                    </div>
                  ) : null}
                </Info>
              ) : null}
              {order.cancelledReason ? (
                <Info label="Lý do hủy">{order.cancelledReason}</Info>
              ) : null}
            </dl>
          </AdminPanel>

          {order.returns.length > 0 ? (
            <AdminPanel title="Yêu cầu đổi trả">
              <ul className="flex flex-col gap-3 text-sm">
                {order.returns.map((entry) => (
                  <li
                    key={entry.code}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <Link
                      href={`/admin/returns/${entry.code}`}
                      className="inline-block py-0.5 font-mono underline-offset-4 hover:underline"
                    >
                      {entry.code}
                    </Link>
                    <ReturnStatusBadge status={entry.status} />
                  </li>
                ))}
              </ul>
            </AdminPanel>
          ) : null}
        </div>
      </div>
    </AdminPage>
  );
}

function Info({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function OrderLines({ items }: { items: AdminOrderDTO["items"] }) {
  return (
    <Table label="Hàng trong đơn">
      <TableHead>
        <TableRow>
          <TableHeaderCell>Sản phẩm</TableHeaderCell>
          <TableHeaderCell numeric>Đơn giá</TableHeaderCell>
          <TableHeaderCell numeric>SL</TableHeaderCell>
          <TableHeaderCell numeric>Thành tiền</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="min-w-56">
              <Link
                href={productHref(item.slug, item.sku)}
                className="inline-block py-0.5 font-medium underline-offset-4 hover:underline"
              >
                {item.productName}
              </Link>
              <p className="text-xs text-ink-2">
                {item.variantName},{" "}
                <span className="font-mono">{item.sku}</span>
              </p>
              {item.flashSale ? (
                <Badge tone="signal" className="mt-1">
                  Flash sale
                </Badge>
              ) : null}
            </TableCell>
            <TableCell numeric>
              {formatVnd(item.unitPrice)}
              {item.originalPrice > item.unitPrice ? (
                <p className="text-xs text-ink-2 line-through">
                  {formatVnd(item.originalPrice)}
                </p>
              ) : null}
            </TableCell>
            <TableCell numeric>{item.quantity}</TableCell>
            <TableCell numeric>{formatVnd(item.lineTotal)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const PAYMENT_TXN_LABELS = {
  pending: "Đang chờ",
  success: "Đã nhận tiền",
  failed: "Không thành công",
} as const;

function Payments({
  code,
  payments,
}: {
  code: string;
  payments: AdminOrderDTO["payments"];
}) {
  return (
    <Table label="Giao dịch VNPay">
      <TableHead>
        <TableRow>
          <TableHeaderCell>Mã giao dịch</TableHeaderCell>
          <TableHeaderCell numeric>Số tiền</TableHeaderCell>
          <TableHeaderCell>Kết quả</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {payments.map((payment) => (
          <TableRow key={payment.id}>
            <TableCell>
              <span className="font-mono text-xs whitespace-nowrap">
                {payment.txnRef}
              </span>
              <p className="text-xs whitespace-nowrap text-ink-2">
                {formatDateTimeVN(new Date(payment.settledAt))}
                {payment.provider === "mock" ? ", giả lập" : ""}
              </p>
            </TableCell>
            <TableCell numeric>{formatVnd(payment.amount)}</TableCell>
            <TableCell>
              {payment.refundedAt !== null ? (
                <span>
                  Đã hoàn lúc {formatDateTimeVN(new Date(payment.refundedAt))}
                  {payment.refundedBy ? `, ${payment.refundedBy}` : ""}
                </span>
              ) : payment.refundDue ? (
                <ActionDialog
                  trigger="Đã hoàn tiền"
                  triggerLabel={`Đã hoàn tiền giao dịch ${payment.txnRef}`}
                  title={`Đã hoàn ${formatVnd(payment.amount)}?`}
                  description="Chỉ bấm khi đã chuyển tiền xong. Khách nhận email báo đã hoàn, và không bỏ đánh dấu được."
                  action={markRefundedAction}
                  hidden={{ code, paymentId: payment.id }}
                  submitLabel="Đánh dấu đã hoàn"
                />
              ) : (
                PAYMENT_TXN_LABELS[payment.status]
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Events({ events }: { events: AdminOrderDTO["events"] }) {
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col divide-y divide-rule">
        {events.toReversed().map((event) => (
          <li
            key={event.id}
            className="flex flex-col gap-0.5 py-2.5 text-sm leading-5 first:pt-0"
          >
            <p className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium">
                {event.from === event.to
                  ? "Ghi chú"
                  : ORDER_STATUS_LABELS[event.to]}
              </span>
              <span className="font-mono text-xs text-ink-2">
                {formatDateTimeVN(new Date(event.at))}
              </span>
            </p>
            {event.note ? <p className="break-words">{event.note}</p> : null}
            <p className="text-xs text-ink-2">
              {event.actor ?? "Hệ thống hoặc khách"}
            </p>
          </li>
        ))}
      </ol>
      <p className="border-t border-rule pt-3 text-xs text-ink-2">
        Khách thấy các dòng này trong trang đơn hàng, trừ tên người thực hiện.
      </p>
    </div>
  );
}
