import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { OrderList } from "@/components/orders/order-list";
import { OrderListSkeleton } from "@/components/orders/order-skeletons";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { listOrders, settleBeforeReading } from "@/lib/data/orders";

export const metadata: Metadata = { title: "Đơn hàng" };

type Props = PageProps<"/account/orders">;

export default function OrdersPage({ searchParams }: Props) {
  return (
    <>
      <AccountHeading title="Đơn hàng" />
      <Suspense fallback={<OrdersSkeleton />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Orders({ searchParams }: Pick<Props, "searchParams">) {
  const { page: raw } = await searchParams;
  const page =
    typeof raw === "string" && /^\d{1,6}$/.test(raw) ? Number(raw) : 1;
  const user = await requireUser("/account/orders");
  await settleBeforeReading(user.id, new Date());
  const list = await listOrders(user.id, { page });

  if (list.total === 0) {
    return (
      <EmptyState
        title="Chưa có đơn hàng nào"
        description="Đơn bạn đặt sẽ nằm ở đây, kèm trạng thái giao hàng."
        action={
          <Link href="/" className={buttonClasses()}>
            Chọn sản phẩm
          </Link>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <p className="font-mono text-sm text-ink-2 tabular">{list.total} đơn</p>
      <OrderList orders={list.orders} />
      <Pagination
        pathname="/account/orders"
        page={list.page}
        totalPages={list.pageCount}
      />
    </div>
  );
}

function OrdersSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Đang tải đơn hàng</span>
      <Skeleton className="h-5 w-14" />
      <OrderListSkeleton rows={6} />
    </div>
  );
}
