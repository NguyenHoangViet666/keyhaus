import type { Metadata } from "next";
import { Suspense } from "react";

import { CartPageView } from "@/components/cart/cart-page-view";
import { Skeleton } from "@/components/ui/skeleton";
import { getCart } from "@/lib/data/cart";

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
  return <CartPageView cart={await getCart()} />;
}

function CartSkeleton() {
  return (
    <div
      aria-busy="true"
      className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12"
    >
      <p className="sr-only">Đang tải giỏ hàng</p>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}
