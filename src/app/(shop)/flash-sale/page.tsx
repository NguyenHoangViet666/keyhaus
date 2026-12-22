import type { Metadata } from "next";
import Link from "next/link";

import { FlashSaleSection } from "@/components/catalog/flash-sale";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getFlashSales } from "@/lib/data/catalog";

export const metadata: Metadata = {
  title: "Flash sale",
  description:
    "Các đợt flash sale đang chạy và sắp tới của KeyHaus, kèm số suất còn lại.",
  alternates: { canonical: "/flash-sale" },
};

export default async function FlashSalePage() {
  const { sales, asOf } = await getFlashSales();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 lg:px-6 lg:pt-12 lg:pb-24">
      <header className="mb-10 flex flex-col gap-3">
        <h1 className="text-3xl leading-tight sm:text-4xl">Flash sale</h1>
        <p className="max-w-2xl text-base leading-7 text-ink-2">
          Mỗi biến thể có một số suất giá sale. Hết suất hoặc hết giờ thì bán
          lại theo giá thường.
        </p>
      </header>
      {sales.length === 0 ? (
        <EmptyState
          title="Hiện chưa có đợt flash sale nào"
          description="Khi có lịch mới, giờ bắt đầu và danh sách sản phẩm sẽ hiện ở đây."
          action={
            <Link
              href="/search?sort=best_selling"
              className={buttonClasses({ variant: "secondary" })}
            >
              Xem hàng bán chạy
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-14">
          {sales.map((sale) => (
            <FlashSaleSection key={sale.id} sale={sale} asOf={asOf} />
          ))}
        </div>
      )}
    </div>
  );
}
