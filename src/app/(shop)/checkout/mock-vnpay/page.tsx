import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Countdown } from "@/components/catalog/countdown";
import { MockPaymentForm } from "@/components/checkout/mock-payment-form";
import { RefreshAt } from "@/components/orders/refresh";
import { AmountsSkeleton } from "@/components/orders/order-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { formatVnd } from "@/lib/domain/money";
import { findMockPayment } from "@/lib/orders/settlement";
import { txnRefSchema } from "@/lib/validation/orders";

export const metadata: Metadata = {
  title: "Thanh toán giả lập",
  robots: { index: false, follow: false },
};

type Props = PageProps<"/checkout/mock-vnpay">;

/**
 * Stands in for VNPay while VNPAY_TMN_CODE is blank (PLAN 6.11). With VNPay
 * configured, `findMockPayment` finds nothing and this is a 404 page.
 */
export default function MockVnpayPage({ searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-8 pb-16 lg:px-6 lg:pt-12 lg:pb-24">
      <Suspense fallback={<MockPaymentSkeleton />}>
        <MockPayment searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MockPayment({ searchParams }: Pick<Props, "searchParams">) {
  const parsed = txnRefSchema.safeParse((await searchParams).ref);
  if (!parsed.success) notFound();
  const user = await requireUser(
    `/checkout/mock-vnpay?ref=${encodeURIComponent(parsed.data)}`,
  );
  const payment = await findMockPayment(user.id, parsed.data, new Date());
  if (!payment) notFound();

  return (
    <div className="flex flex-col gap-6 border border-ink p-6">
      <header className="flex flex-col gap-2">
        <p className="eyebrow text-ink-2">Chế độ thử, không trừ tiền thật</p>
        <h1 className="text-2xl leading-8">Thanh toán VNPay giả lập</h1>
        <p className="text-sm leading-6 text-ink-2">
          Trang này thay cho cổng VNPay vì shop chưa cấu hình tài khoản VNPay.
          Chọn kết quả muốn thử.
        </p>
      </header>
      <dl className="flex flex-col gap-3 border-y border-rule py-4 text-sm">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink-2">Đơn hàng</dt>
          <dd className="font-mono font-semibold tabular">
            {payment.orderCode}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink-2">Mã giao dịch</dt>
          <dd className="font-mono tabular">{payment.txnRef}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink-2">Số tiền</dt>
          <dd className="font-mono text-xl font-semibold tabular">
            {formatVnd(payment.amount)}
          </dd>
        </div>
      </dl>
      <Countdown to={payment.expiresAt} label="Hết hạn" />
      <RefreshAt at={payment.expiresAt} />
      <MockPaymentForm txnRef={payment.txnRef} />
      <Link
        href={`/account/orders/${payment.orderCode}`}
        className="inline-flex min-h-6 items-center self-start text-sm underline underline-offset-4 pointer-coarse:min-h-10"
      >
        Để sau, xem đơn hàng
      </Link>
    </div>
  );
}

function MockPaymentSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6 border border-ink p-6">
      <span className="sr-only">Đang tải trang thanh toán</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-56 max-w-full" />
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="h-12" />
      </div>
      <AmountsSkeleton rows={2} className="border-y border-rule py-4" />
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-36" />
    </div>
  );
}
