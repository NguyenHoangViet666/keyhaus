import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CheckoutPageView } from "@/components/checkout/checkout-page-view";
import { AmountsSkeleton } from "@/components/orders/order-skeletons";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { readCouponCode } from "@/lib/cart/cookies";
import { readCheckoutChoice } from "@/lib/checkout/cookies";
import { hasWards } from "@/lib/data/addresses";
import { readCheckout } from "@/lib/data/checkout";
import { vnpayConfig } from "@/lib/payments/vnpay";

export const metadata: Metadata = {
  title: "Thanh toán",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 lg:px-6 lg:pt-12 lg:pb-24">
      <h1 className="mb-8 text-3xl leading-tight sm:text-4xl">Thanh toán</h1>
      <Suspense fallback={<CheckoutSkeleton />}>
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  const user = await requireUser("/checkout");
  const [choice, couponCode, offersWards] = await Promise.all([
    readCheckoutChoice(),
    readCouponCode(),
    hasWards(),
  ]);
  const view = await readCheckout(user, { ...choice, couponCode }, new Date());
  if (!view) {
    return (
      <EmptyState
        title="Chưa có gì để thanh toán"
        description="Giỏ hàng đang trống. Đơn vừa đặt nằm trong mục Đơn hàng."
        action={
          <>
            <Link href="/" className={buttonClasses()}>
              Chọn sản phẩm
            </Link>
            <Link
              href="/account/orders"
              className={buttonClasses({ variant: "secondary" })}
            >
              Xem đơn hàng
            </Link>
          </>
        }
      />
    );
  }
  return (
    <CheckoutPageView
      view={view}
      addressContext={{
        owner: {
          fullName: user.fullName,
          phone: user.phone ?? view.addresses[0]?.phone ?? null,
        },
        offersWards,
      }}
      mockPayments={vnpayConfig() === null}
    />
  );
}

function CheckoutSkeleton() {
  return (
    <div
      aria-busy="true"
      className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12"
    >
      <p className="sr-only">Đang tải trang thanh toán</p>
      <div className="flex min-w-0 flex-col gap-10">
        {[
          { title: "Địa chỉ nhận hàng", rows: 2 },
          { title: "Cách thanh toán", rows: 2 },
        ].map(({ title, rows }) => (
          <div key={title} className="flex flex-col gap-4">
            <h2 className="border-b border-ink pb-3 text-xl leading-7">
              {title}
            </h2>
            <div>
              {Array.from({ length: rows }, (_, index) => (
                <div
                  key={index}
                  className="flex gap-3 border-b border-rule px-1 py-4"
                >
                  <Skeleton className="size-4 shrink-0 rounded-full" />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Skeleton className="h-4 w-52 max-w-full" />
                    <Skeleton className="h-4 w-80 max-w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="flex flex-col gap-4">
          <h2 className="border-b border-ink pb-3 text-xl leading-7">
            Ghi chú
          </h2>
          <Skeleton className="h-28" />
        </div>
      </div>
      <div className="flex flex-col gap-5 border border-ink p-5">
        <h2 className="text-lg leading-6">Đơn hàng</h2>
        <div className="border-t border-rule">
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="flex gap-3 border-b border-rule py-3">
              <Skeleton className="size-14 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-44 max-w-full" />
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
          ))}
        </div>
        <Skeleton className="h-10 pointer-coarse:h-11" />
        <AmountsSkeleton className="border-t border-rule pt-4" />
        <Skeleton className="h-12" />
      </div>
    </div>
  );
}
