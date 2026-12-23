import type { Metadata } from "next";
import { Suspense } from "react";

import { CartPageView } from "@/components/cart/cart-page-view";
import { LeftOverNotice } from "@/components/cart/left-over-notice";
import { AmountsSkeleton } from "@/components/orders/order-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { getCart, getLeftOver } from "@/lib/data/cart";

export const metadata: Metadata = {
  title: "Giỏ hàng",
  robots: { index: false, follow: true },
};

export default function CartPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 lg:px-6 lg:pt-12 lg:pb-24">
      <h1 className="mb-8 text-3xl leading-tight sm:text-4xl">Giỏ hàng</h1>
      <Suspense fallback={<CartSkeleton />}>
        <CartContent />
      </Suspense>
    </div>
  );
}

/** Price, stock and status are read again on every visit (PLAN 6.10). */
async function CartContent() {
  const [cart, leftOver] = await Promise.all([getCart(), getLeftOver()]);
  return (
    <>
      {leftOver.length > 0 ? <LeftOverNotice lines={leftOver} /> : null}
      <CartPageView cart={cart} />
    </>
  );
}

function CartSkeleton() {
  return (
    <div
      aria-busy="true"
      className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12"
    >
      <p className="sr-only">Đang tải giỏ hàng</p>
      <div className="border-t border-ink">
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="flex gap-4 border-b border-rule py-4 sm:gap-6 sm:py-6"
          >
            <Skeleton className="size-20 shrink-0 sm:size-28" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-56 max-w-full" />
              <Skeleton className="h-4 w-28" />
              <div className="mt-auto flex items-end justify-between gap-4">
                <Skeleton className="h-10 w-28 pointer-coarse:h-11" />
                <Skeleton className="h-5 w-20" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-5 border border-ink p-5">
        <h2 className="text-lg leading-6">Tóm tắt đơn</h2>
        <Skeleton className="h-10 pointer-coarse:h-11" />
        <AmountsSkeleton rows={2} className="border-t border-rule pt-4" />
        <Skeleton className="h-12" />
      </div>
    </div>
  );
}
