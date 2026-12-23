import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { Countdown } from "@/components/catalog/countdown";
import { CancelOrderButton } from "@/components/orders/cancel-order-button";
import { OrderAmounts } from "@/components/orders/order-amounts";
import { OrderItems } from "@/components/orders/order-items";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { PayButton } from "@/components/orders/pay-button";
import { RefreshAt } from "@/components/orders/refresh";
import { ReorderButton } from "@/components/orders/reorder-button";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import type { OrderDTO } from "@/lib/data/order-types";
import { getOrder, settleBeforeReading } from "@/lib/data/orders";
import { addressLine } from "@/lib/domain/addresses";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import {
  canTransition,
  PAYMENT_METHOD_LABELS,
} from "@/lib/domain/order-status";
import { isRefundDue, paymentStatusLabel } from "@/lib/domain/payments";
import { formatPoints } from "@/lib/domain/points";
import { orderCodeSchema } from "@/lib/validation/orders";

export const metadata: Metadata = { title: "Chi tiết đơn hàng" };

type Props = PageProps<"/account/orders/[code]">;

export default function OrderPage({ params }: Props) {
  return (
    <>
      <Link
        href="/account/orders"
        className="inline-flex items-center gap-2 self-start text-sm underline-offset-4 hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Tất cả đơn hàng
      </Link>
      <Suspense fallback={<OrderSkeleton />}>
        <Order params={params} />
      </Suspense>
    </>
  );
}

async function Order({ params }: Pick<Props, "params">) {
  const parsed = orderCodeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  const code = parsed.data;
  const user = await requireUser(`/account/orders/${code}`);
  await settleBeforeReading(user.id, new Date());
  // An order of somebody else reads like one that does not exist.
  const order = await getOrder(user.id, code);
  if (!order) notFound();

  const waiting = order.status === "pending_payment";
  return (
    <>
      <header className="flex flex-col gap-3 border-b border-ink pb-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="font-mono text-2xl leading-8 tracking-tight sm:text-3xl">
            <span className="sr-only">Đơn hàng </span>
            {order.code}
          </h1>
          <OrderStatusBadge status={order.status} />
        </div>
        <p className="text-sm leading-6 text-ink-2">
          Đặt lúc{" "}
          <span className="font-mono tabular">
            {formatDateTimeVN(new Date(order.placedAt))}
          </span>
        </p>
      </header>

      {waiting && order.paymentExpiresAt ? (
        <section
          aria-label="Thanh toán đơn hàng"
          className="flex flex-col items-start gap-3 border border-ink p-5"
        >
          <p className="text-sm leading-6">
            Đơn đang chờ thanh toán qua VNPay. Quá hạn, đơn tự hủy.
          </p>
          <Countdown to={order.paymentExpiresAt} label="Hết hạn" />
          <RefreshAt at={order.paymentExpiresAt} />
          <PayButton
            code={order.code}
            label={`Thanh toán lại · ${formatVnd(order.total)}`}
          />
        </section>
      ) : null}
      {order.status === "cancelled" ? (
        <Alert tone="info" title="Đơn đã hủy">
          <p>{order.cancelledReason}</p>
          {isRefundDue(order) ? (
            <p>Shop đã nhận {formatVnd(order.total)} và sẽ hoàn lại cho bạn.</p>
          ) : null}
        </Alert>
      ) : null}
      {order.trackingCode ? (
        <section
          aria-label="Vận chuyển"
          className="flex flex-col gap-1 border border-ink p-5"
        >
          <p className="eyebrow text-ink-2">Mã vận đơn</p>
          <p className="font-mono text-xl font-semibold break-all tabular">
            {order.trackingCode}
          </p>
          {order.carrier ? (
            <p className="text-sm leading-6">{order.carrier}</p>
          ) : null}
        </section>
      ) : null}

      <div className="flex flex-wrap items-start gap-2">
        {waiting ? null : <ReorderButton code={order.code} />}
        <Link
          href={`/account/orders/${order.code}/invoice`}
          className={buttonClasses({ variant: "secondary" })}
        >
          Xem hoá đơn
        </Link>
        {canTransition(order.status, "cancelled", "customer") ? (
          <CancelOrderButton code={order.code} givesBack={givesBack(order)} />
        ) : null}
        {/* TODO(phase-7): return request and a review per product (PLAN 8.2). */}
      </div>

      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <h2 className="sr-only">Sản phẩm</h2>
          <OrderItems items={order.items} />
          <OrderAmounts
            order={order}
            className="w-full sm:max-w-sm sm:self-end"
          />
        </div>
        <div className="flex flex-col gap-8">
          <Panel title="Tình trạng đơn">
            <OrderTimeline events={order.events} />
          </Panel>
          <Panel title="Giao tới">
            <p className="font-medium">{order.ship.name}</p>
            <p className="font-mono tabular">{order.ship.phone}</p>
            <p>{addressLine(order.ship)}</p>
            {order.note ? (
              <p className="mt-2 whitespace-pre-line text-ink-2">
                Ghi chú: {order.note}
              </p>
            ) : null}
          </Panel>
          <Panel title="Thanh toán">
            <p>{PAYMENT_METHOD_LABELS[order.paymentMethod]}</p>
            <p className="text-ink-2">{paymentStatusLabel(order)}</p>
            {order.pointsEarned > 0 && order.status !== "cancelled" ? (
              <p className="mt-2 text-ink-2">
                {order.status === "delivered" || order.status === "completed"
                  ? `Đã tích ${formatPoints(order.pointsEarned)}.`
                  : `Tích ${formatPoints(order.pointsEarned)} khi giao thành công.`}
              </p>
            ) : null}
          </Panel>
        </div>
      </div>
    </>
  );
}

/** "mã CHAOBAN và 200 điểm", or null when the order used neither. */
function givesBack(order: OrderDTO): string | null {
  const parts = [
    order.couponCode ? `lượt dùng mã ${order.couponCode}` : null,
    order.pointsUsed > 0 ? formatPoints(order.pointsUsed) : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(" và ") : null;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 text-sm leading-6">
      <h2 className="border-b border-ink pb-2 text-base leading-6">{title}</h2>
      <div className="break-words">{children}</div>
    </section>
  );
}

function OrderSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Đang tải đơn hàng</span>
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-10 w-80 max-w-full" />
      <Skeleton className="h-64" />
    </div>
  );
}
