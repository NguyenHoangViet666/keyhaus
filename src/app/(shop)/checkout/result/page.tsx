import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { Countdown } from "@/components/catalog/countdown";
import { OrderAmounts } from "@/components/orders/order-amounts";
import { AmountsSkeleton } from "@/components/orders/order-skeletons";
import { PayButton } from "@/components/orders/pay-button";
import { RefreshAt, RefreshWhileWaiting } from "@/components/orders/refresh";
import { ReorderButton } from "@/components/orders/reorder-button";
import { EnterKey } from "@/components/shop/enter-key";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import type { OrderDTO } from "@/lib/data/order-types";
import { getOrder, settleBeforeReading } from "@/lib/data/orders";
import { addressLine } from "@/lib/domain/addresses";
import { formatVnd } from "@/lib/domain/money";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/domain/order-status";
import { isRefundDue } from "@/lib/domain/payments";
import { resultPath } from "@/lib/payments/start";
import { verifyReturn, vnpayConfig } from "@/lib/payments/vnpay";
import { orderCodeSchema } from "@/lib/validation/orders";

export const metadata: Metadata = {
  title: "Kết quả đặt hàng",
  robots: { index: false, follow: false },
};

type Props = PageProps<"/checkout/result">;

export default function ResultPage({ searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-8 pb-16 lg:px-6 lg:pt-12 lg:pb-24">
      <Suspense fallback={<ResultSkeleton />}>
        <Result searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/**
 * Shows the order as the database has it. The parameters VNPay adds to the
 * link never change an order (PLAN 6.11): that is up to the IPN.
 */
async function Result({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;
  const parsed = orderCodeSchema.safeParse(query.code);
  if (!parsed.success) notFound();
  const code = parsed.data;
  const user = await requireUser(resultPath(code));
  await settleBeforeReading(user.id, new Date());
  const order = await getOrder(user.id, code);
  if (!order) notFound();

  const saysPaid =
    order.status === "pending_payment" && returnedFromPaying(query);
  return (
    <div className="flex flex-col gap-8">
      <Outcome order={order} email={user.email} saysPaid={saysPaid} />

      <div className="grid gap-8 border-t border-ink pt-6 sm:grid-cols-2">
        <dl className="flex flex-col gap-4 text-sm leading-6">
          <Fact label="Giao tới">
            {order.ship.name},{" "}
            <span className="font-mono tabular">{order.ship.phone}</span>
            <br />
            {addressLine(order.ship)}
          </Fact>
          <Fact label="Thanh toán">
            {PAYMENT_METHOD_LABELS[order.paymentMethod]}
          </Fact>
        </dl>
        <OrderAmounts order={order} />
      </div>

      <div className="flex flex-wrap items-start gap-2">
        <Link
          href={`/account/orders/${order.code}`}
          className={buttonClasses({ variant: "secondary" })}
        >
          Xem chi tiết đơn
        </Link>
        {order.status === "cancelled" ? (
          <ReorderButton code={order.code} variant="primary" />
        ) : (
          <Link href="/" className={buttonClasses({ variant: "ghost" })}>
            Tiếp tục mua hàng
          </Link>
        )}
      </div>
    </div>
  );
}

/** VNPay signed "paid" on the way back, but its server has not called yet. */
function returnedFromPaying(query: Awaited<Props["searchParams"]>): boolean {
  const config = vnpayConfig();
  if (!config) return false;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of [value ?? []].flat()) params.append(key, item);
  }
  const answer = verifyReturn(params, config);
  return answer.valid && answer.success;
}

function Outcome({
  order,
  email,
  saysPaid,
}: {
  order: OrderDTO;
  email: string;
  saysPaid: boolean;
}) {
  const { status, code } = order;
  if (status === "pending_payment") {
    return saysPaid ? (
      <Heading title="Đang chờ VNPay xác nhận" code={code}>
        <p>
          VNPay báo bạn đã thanh toán {formatVnd(order.total)}. Shop đang chờ
          VNPay gửi xác nhận, trang này tự cập nhật.
        </p>
        <RefreshWhileWaiting />
      </Heading>
    ) : (
      <Heading title="Đơn đang chờ thanh toán" code={code}>
        <p>
          Shop giữ hàng cho bạn tới khi hết hạn thanh toán. Quá hạn, đơn tự hủy.
        </p>
        {order.paymentExpiresAt ? (
          <>
            <Countdown to={order.paymentExpiresAt} label="Hết hạn" />
            <RefreshAt at={order.paymentExpiresAt} />
          </>
        ) : null}
        <PayButton
          code={code}
          label={`Thanh toán · ${formatVnd(order.total)}`}
          size="lg"
        />
      </Heading>
    );
  }
  if (status === "cancelled") {
    return (
      <Heading title="Đơn đã hủy" code={code}>
        <p>{order.cancelledReason}</p>
        {isRefundDue(order) ? (
          <Alert title="Shop sẽ hoàn tiền cho bạn">
            Đã nhận {formatVnd(order.total)} cho đơn này.
          </Alert>
        ) : (
          <p>
            {order.paymentStatus === "refunded"
              ? `Shop đã hoàn ${formatVnd(order.total)} cho đơn này. `
              : order.paymentMethod === "vnpay"
                ? "Shop chưa nhận được tiền cho đơn này. "
                : null}
            Mã giảm giá và điểm đã dùng được trả lại.
          </p>
        )}
      </Heading>
    );
  }
  if (status === "pending") {
    const paid = order.paymentStatus === "paid";
    return (
      <Heading
        title={paid ? "Đã thanh toán, đơn đang chờ xác nhận" : "Đã đặt hàng"}
        code={code}
        mark={<EnterKey />}
      >
        <p>
          {paid
            ? `Shop đã nhận ${formatVnd(order.total)} qua VNPay.`
            : `Bạn trả ${formatVnd(order.total)} khi nhận hàng.`}{" "}
          Thư xác nhận gửi tới{" "}
          <span className="font-mono break-all">{email}</span>.
        </p>
      </Heading>
    );
  }
  return (
    <Heading
      title={`Đơn ${ORDER_STATUS_LABELS[status].toLowerCase()}`}
      code={code}
    >
      <p>Theo dõi đơn trong mục Đơn hàng.</p>
    </Heading>
  );
}

function Heading({
  title,
  code,
  mark,
  children,
}: {
  title: string;
  code: string;
  /** Drawn above the title. */
  mark?: ReactNode;
  children: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4">
      {mark}
      <h1 className="text-3xl leading-tight sm:text-4xl">{title}</h1>
      <p className="font-mono text-2xl font-semibold tracking-tight tabular">
        <span className="sr-only">Mã đơn </span>
        {code}
      </p>
      <div className="flex flex-col items-start gap-4 text-base leading-7">
        {children}
      </div>
    </header>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="eyebrow text-ink-2">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

function ResultSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <p className="sr-only">Đang tải kết quả đặt hàng</p>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-14 max-w-xl" />
      </div>
      <div className="grid gap-8 border-t border-ink pt-6 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-12" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-5 w-48 max-w-full" />
        </div>
        <AmountsSkeleton />
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-40 pointer-coarse:h-11" />
        <Skeleton className="h-10 w-40 pointer-coarse:h-11" />
      </div>
    </div>
  );
}
