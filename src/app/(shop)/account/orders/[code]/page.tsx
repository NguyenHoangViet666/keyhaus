import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { OwnReview } from "@/components/after-sales/own-review";
import { ReturnStatusBadge } from "@/components/after-sales/return-status-badge";
import { Countdown } from "@/components/catalog/countdown";
import { CancelOrderButton } from "@/components/orders/cancel-order-button";
import { OrderAmounts } from "@/components/orders/order-amounts";
import { OrderItems } from "@/components/orders/order-items";
import {
  AmountsSkeleton,
  OrderItemsSkeleton,
} from "@/components/orders/order-skeletons";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { PayButton } from "@/components/orders/pay-button";
import { RefreshAt } from "@/components/orders/refresh";
import { ReorderButton } from "@/components/orders/reorder-button";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import {
  getOwnReviews,
  getReturnOptions,
  listReturns,
} from "@/lib/data/after-sales";
import type { ReturnDTO, ReturnOptionsDTO } from "@/lib/data/after-sales-types";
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
        className="inline-flex min-h-6 items-center gap-2 self-start text-sm underline-offset-4 hover:underline pointer-coarse:min-h-10"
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
  const now = new Date();
  await settleBeforeReading(user.id, now);
  // An order of somebody else reads like one that does not exist.
  const order = await getOrder(user.id, code);
  if (!order) notFound();

  const waiting = order.status === "pending_payment";
  const received = order.status === "delivered" || order.status === "completed";
  const [options, returns, reviews] = received
    ? await Promise.all([
        getReturnOptions(user.id, code, now),
        listReturns(user.id, { orderCode: code }),
        getOwnReviews(
          user.id,
          order.items.map((item) => item.productId),
          now,
        ),
      ])
    : [null, null, null];
  const canReturn = options !== null && isReturnable(options);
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
          Xem hóa đơn
        </Link>
        {canTransition(order.status, "cancelled", "customer") ? (
          <CancelOrderButton code={order.code} givesBack={givesBack(order)} />
        ) : null}
        {canReturn ? (
          <Link
            href={`/account/orders/${order.code}/return`}
            className={buttonClasses({ variant: "secondary" })}
          >
            Yêu cầu đổi trả
          </Link>
        ) : null}
      </div>

      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <h2 className="sr-only">Sản phẩm</h2>
          <OrderItems items={order.items} />
          <OrderAmounts
            order={order}
            className="w-full sm:max-w-sm sm:self-end"
          />
          {reviews ? (
            <section
              aria-labelledby="order-reviews"
              className="mt-4 flex flex-col"
            >
              <h2
                id="order-reviews"
                className="border-b border-ink pb-2 text-xl leading-7"
              >
                Đánh giá sản phẩm
              </h2>
              <ul>
                {productsOf(order).map((product) => (
                  <li key={product.id} className="border-b border-rule py-4">
                    <OwnReview
                      product={product}
                      review={reviews.get(product.id) ?? null}
                      title={product.name}
                      empty="Chưa đánh giá"
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        <div className="flex flex-col gap-8">
          <Panel title="Tình trạng đơn">
            <OrderTimeline events={order.events} />
          </Panel>
          {options && returns && (canReturn || returns.total > 0) ? (
            <Panel title="Đổi trả">
              <Returns
                deadline={canReturn ? options.deadline : null}
                returns={returns.items}
              />
            </Panel>
          ) : null}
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

/** Still in time, and not every unit is in a request already. */
const isReturnable = ({ refusal, lines }: ReturnOptionsDTO): boolean =>
  refusal === null && lines.some((line) => line.remaining > 0);

/** One entry per product: a review is about the product, not the variant. */
function productsOf(order: OrderDTO): { id: number; name: string }[] {
  const names = new Map(
    order.items.map((item) => [item.productId, item.productName]),
  );
  return [...names].map(([id, name]) => ({ id, name }));
}

function Returns({
  deadline,
  returns,
}: {
  /** null: nothing more can be sent. */
  deadline: number | null;
  returns: ReturnDTO[];
}) {
  return (
    <div className="flex flex-col gap-3">
      {returns.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {returns.map((request) => (
            <li
              key={request.code}
              className="flex flex-wrap items-center gap-x-3 gap-y-1"
            >
              <Link
                href="/account/returns"
                className="font-mono tabular underline underline-offset-4"
              >
                {request.code}
              </Link>
              <ReturnStatusBadge status={request.status} />
            </li>
          ))}
        </ul>
      ) : null}
      {deadline ? (
        <p className="text-ink-2">
          Gửi yêu cầu trước{" "}
          <span className="font-mono tabular">
            {formatDateTimeVN(new Date(deadline))}
          </span>
          .
        </p>
      ) : null}
    </div>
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
      <div className="flex flex-col gap-3 border-b border-ink pb-5">
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-6 w-48" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-28 pointer-coarse:h-11" />
        <Skeleton className="h-10 w-32 pointer-coarse:h-11" />
      </div>
      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <OrderItemsSkeleton rows={2} />
          <AmountsSkeleton className="w-full sm:max-w-sm sm:self-end" />
        </div>
        <div className="flex flex-col gap-8">
          {["Tình trạng đơn", "Giao tới", "Thanh toán"].map((title) => (
            <Panel key={title} title={title}>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-52 max-w-full" />
              </div>
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}
