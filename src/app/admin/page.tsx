import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  AdminHeading,
  AdminPage,
  AdminPanel,
} from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { Alert } from "@/components/ui/alert";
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
import { getDashboard, type DashboardDTO } from "@/lib/data/admin/dashboard";
import {
  getMailHealth,
  MAIL_FAILED_DAYS,
  type MailHealthDTO,
} from "@/lib/data/admin/mail-health";
import { DUE_PER_VIEW, settleBeforeStaffRead } from "@/lib/data/admin/orders";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import { REVENUE_DAYS } from "@/lib/domain/revenue";

export const metadata: Metadata = {
  title: "Tổng quan",
};

export default function DashboardPage() {
  return (
    <Suspense fallback={<AdminSkeleton shape="dashboard" />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const user = await requireRole(STAFF_ROLES, "/admin");
  const now = new Date();
  await settleBeforeStaffRead({ newest: DUE_PER_VIEW }, now);
  const [{ revenue, waiting, topProducts, latestOrders }, mail] =
    await Promise.all([getDashboard(now), getMailHealth(now)]);
  const link =
    "inline-block py-0.5 text-sm font-medium underline-offset-4 hover:underline focus-visible:underline";

  return (
    <AdminPage>
      <AdminHeading
        title="Tổng quan"
        description={`Số liệu lúc ${formatDateTimeVN(now)}, tính theo ngày ở Việt Nam.`}
      />
      <MailNotice mail={mail} />

      <section aria-labelledby="doanh-thu">
        <h2 id="doanh-thu" className="sr-only">
          Doanh thu
        </h2>
        <dl className="grid grid-cols-1 border-t border-l border-rule sm:grid-cols-3">
          <RevenueStat label="Doanh thu hôm nay" amount={revenue.today} />
          <RevenueStat label="7 ngày" amount={revenue.week} />
          <RevenueStat label={`${REVENUE_DAYS} ngày`} amount={revenue.month} />
        </dl>
      </section>

      <section aria-labelledby="can-xu-ly">
        <h2 id="can-xu-ly" className="sr-only">
          Việc cần xử lý
        </h2>
        <ul className="grid grid-cols-2 border-t border-l border-rule lg:grid-cols-4">
          <WaitingStat
            href="/admin/orders?status=pending"
            label="Đơn chờ xác nhận"
            value={waiting.orders}
          />
          <WaitingStat
            href="/admin/returns?status=open"
            label="Đổi trả chờ xử lý"
            value={waiting.returns}
          />
          <WaitingStat
            href="/admin/inventory?stock=low"
            label="Biến thể sắp hết hàng"
            value={waiting.lowStock}
          />
          <WaitingStat
            href="/admin/orders?payment=refund_due"
            label="Đơn cần hoàn tiền"
            value={waiting.refunds}
          />
        </ul>
      </section>

      <AdminPanel title={`Doanh thu ${REVENUE_DAYS} ngày`}>
        <div className="flex flex-col gap-4">
          <RevenueChart days={revenue.days} />
          <p className="max-w-3xl text-xs leading-5 text-ink-2">
            Gồm đơn đã giao, đơn hoàn tất và đơn VNPay đã thanh toán, tính vào
            ngày tiền về. Không gồm đơn đã hủy. Chưa trừ tiền hoàn của yêu cầu
            đổi trả.
          </p>
          <RevenueTable days={revenue.days} />
        </div>
      </AdminPanel>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <AdminPanel title={`Bán chạy trong ${REVENUE_DAYS} ngày`}>
          {topProducts.length === 0 ? (
            <p className="text-sm text-ink-2">Chưa bán được sản phẩm nào.</p>
          ) : (
            <Table label="10 sản phẩm bán chạy nhất">
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Sản phẩm</TableHeaderCell>
                  <TableHeaderCell numeric>Đã bán</TableHeaderCell>
                  <TableHeaderCell numeric>Tiền hàng</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {topProducts.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="min-w-48">
                      {/* Staff cannot open the product form (PLAN 7.5). */}
                      <Link
                        href={
                          user.role === "admin"
                            ? `/admin/products/${product.id}`
                            : `/p/${product.slug}`
                        }
                        className={link}
                      >
                        {product.name}
                      </Link>
                    </TableCell>
                    <TableCell numeric>{product.units}</TableCell>
                    <TableCell numeric>{formatVnd(product.revenue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AdminPanel>

        <AdminPanel
          title="Đơn mới nhất"
          aside={
            <Link href="/admin/orders" className={link}>
              Tất cả đơn
            </Link>
          }
        >
          {latestOrders.length === 0 ? (
            <p className="text-sm text-ink-2">Chưa có đơn nào.</p>
          ) : (
            <Table label="Đơn mới nhất">
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Mã đơn</TableHeaderCell>
                  <TableHeaderCell>Trạng thái</TableHeaderCell>
                  <TableHeaderCell numeric>Tổng</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {latestOrders.map((order) => (
                  <TableRow key={order.code}>
                    <TableCell>
                      <Link
                        href={`/admin/orders/${order.code}`}
                        className={`font-mono whitespace-nowrap ${link}`}
                      >
                        {order.code}
                      </Link>
                      <p className="text-xs text-ink-2">
                        {order.customer},{" "}
                        {formatDateTimeVN(new Date(order.placedAt))}
                      </p>
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={order.status} />
                    </TableCell>
                    <TableCell numeric>{formatVnd(order.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AdminPanel>
      </div>
    </AdminPage>
  );
}

/** Only there when customers did not get a mail. */
function MailNotice({ mail }: { mail: MailHealthDTO }) {
  if (mail.latest.length === 0) return null;
  const counts = [
    mail.failed > 0
      ? `${mail.failed} thư không gửi được trong ${MAIL_FAILED_DAYS} ngày qua`
      : null,
    mail.waiting > 0 ? `${mail.waiting} thư chờ gửi hơn 1 tiếng` : null,
  ].filter((text) => text !== null);
  return (
    <Alert tone="danger" title={counts.join(", ")}>
      <p>
        Kiểm tra cấu hình SMTP và lịch chạy <code>npm run jobs</code>. Thư hỏng
        hẳn không tự gửi lại, cần thì liên hệ khách.
      </p>
      <ul className="mt-2 flex flex-col gap-1">
        {mail.latest.map((item) => (
          <li key={item.id} className="break-words">
            <span className="font-mono text-xs">{item.to}</span>
            {`: ${item.subject}, ${formatDateTimeVN(new Date(item.queuedAt))}, ${item.failed ? "không gửi được" : "đang chờ"}`}
          </li>
        ))}
      </ul>
    </Alert>
  );
}

function RevenueStat({
  label,
  amount,
}: {
  label: string;
  amount: { revenue: number; orders: number };
}) {
  return (
    <div className="flex flex-col gap-1 border-r border-b border-rule p-4">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="font-mono text-2xl font-semibold tabular">
        {formatVnd(amount.revenue)}
      </dd>
      <dd className="font-mono text-xs text-ink-2">{amount.orders} đơn</dd>
    </div>
  );
}

function WaitingStat({
  href,
  label,
  value,
}: {
  href: string;
  label: string;
  value: number;
}) {
  return (
    <li className="flex border-r border-b border-rule">
      <Link
        href={href}
        className="flex flex-1 flex-col gap-1 p-4 hover:bg-paper-2 focus-visible:-outline-offset-2"
      >
        <span className="font-mono text-2xl font-semibold tabular">
          {value}
        </span>
        <span className="text-sm text-ink-2">{label}</span>
      </Link>
    </li>
  );
}

function RevenueTable({ days }: { days: DashboardDTO["revenue"]["days"] }) {
  return (
    <details>
      <summary className="w-fit cursor-pointer py-0.5 text-sm font-medium underline-offset-4 hover:underline pointer-coarse:py-2.5">
        Xem số liệu từng ngày
      </summary>
      <div className="mt-3 max-w-xl">
        <Table label="Doanh thu từng ngày">
          <TableHead>
            <TableRow>
              <TableHeaderCell>Ngày</TableHeaderCell>
              <TableHeaderCell numeric>Số đơn</TableHeaderCell>
              <TableHeaderCell numeric>Doanh thu</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {days.toReversed().map(({ day, orders, revenue }) => (
              <TableRow key={day}>
                <TableCell className="font-mono whitespace-nowrap">
                  {day.split("-").toReversed().join("/")}
                </TableCell>
                <TableCell numeric>{orders}</TableCell>
                <TableCell numeric>{formatVnd(revenue)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}
