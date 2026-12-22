import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import {
  ProductGrid,
  ProductGridSkeleton,
} from "@/components/catalog/product-grid";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth/dal";
import { getWishlist } from "@/lib/data/wishlist";

export const metadata: Metadata = {
  title: "Yêu thích",
};

export default function WishlistPage() {
  return (
    <>
      <AccountHeading
        title="Yêu thích"
        description="Bỏ yêu thích ngay trên trang của từng sản phẩm."
      />
      <Suspense fallback={<ProductGridSkeleton count={3} columnCount={3} />}>
        <Wishlist />
      </Suspense>
    </>
  );
}

async function Wishlist() {
  const user = await requireUser("/account/wishlist");
  // Flash-sale prices depend on the clock: read it per request.
  await io();
  const { items, asOf } = await getWishlist(user.id, new Date());
  if (items.length === 0) {
    return (
      <EmptyState
        title="Chưa lưu sản phẩm nào"
        description="Bấm “Yêu thích” ở trang sản phẩm để giữ lại xem sau."
        action={
          <Link href="/c/ban-phim" className={buttonClasses()}>
            Xem bàn phím
          </Link>
        }
      />
    );
  }
  return (
    <ProductGrid
      label="Sản phẩm yêu thích"
      products={items}
      asOf={asOf}
      columnCount={3}
      headingLevel="h2"
    />
  );
}
