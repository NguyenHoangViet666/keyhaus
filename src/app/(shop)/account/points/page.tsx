import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { PointChanges } from "@/components/account/point-changes";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { listPointChanges } from "@/lib/data/after-sales";
import { formatVnd } from "@/lib/domain/money";
import {
  formatPoints,
  MIN_POINTS_TO_USE,
  POINT_VALUE_VND,
  POINTS_STEP,
  pointsToVnd,
  VND_PER_EARNED_POINT,
} from "@/lib/domain/points";
import { parsePageParam } from "@/lib/ui/pagination";

export const metadata: Metadata = { title: "Điểm thưởng" };

type Props = PageProps<"/account/points">;

export default function PointsPage({ searchParams }: Props) {
  return (
    <>
      <AccountHeading
        title="Điểm thưởng"
        description={`Đơn giao thành công tích 1 điểm cho mỗi ${formatVnd(VND_PER_EARNED_POINT)} tiền hàng. Khi đặt hàng, 1 điểm trừ ${formatVnd(POINT_VALUE_VND)}: dùng từ ${MIN_POINTS_TO_USE} điểm, theo bội số của ${POINTS_STEP}, tối đa một nửa tiền hàng sau mã giảm giá.`}
      />
      <Suspense fallback={<PointsSkeleton />}>
        <Points searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Points({ searchParams }: Pick<Props, "searchParams">) {
  const { page } = await searchParams;
  const user = await requireUser("/account/points");
  const list = await listPointChanges(user.id, { page: parsePageParam(page) });

  return (
    <div className="flex flex-col gap-8">
      <p className="flex flex-col gap-1 border border-ink p-5">
        <span className="eyebrow text-ink-2">Đang có</span>
        <span className="font-mono text-3xl leading-10 font-semibold tabular">
          {formatPoints(user.pointsBalance)}
        </span>
        <span className="text-sm leading-6 text-ink-2">
          Trừ được{" "}
          <span className="font-mono tabular">
            {formatVnd(pointsToVnd(user.pointsBalance))}
          </span>{" "}
          khi đặt hàng
        </span>
      </p>
      {list.total === 0 ? (
        <EmptyState
          title="Chưa có lần cộng hay trừ điểm nào"
          description="Điểm được cộng khi đơn giao thành công."
          action={
            <Link href="/" className={buttonClasses()}>
              Chọn sản phẩm
            </Link>
          }
        />
      ) : (
        <section
          aria-labelledby="point-history"
          className="flex flex-col gap-4"
        >
          <h2 id="point-history" className="text-xl leading-7">
            Lịch sử điểm
          </h2>
          <PointChanges changes={list.items} />
          <Pagination
            pathname="/account/points"
            page={list.page}
            totalPages={list.pageCount}
          />
        </section>
      )}
    </div>
  );
}

function PointsSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <span className="sr-only">Đang tải lịch sử điểm</span>
      <div className="flex flex-col gap-2 border border-ink p-5">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-5 w-56 max-w-full" />
      </div>
      <div className="flex flex-col gap-4">
        <h2 className="text-xl leading-7">Lịch sử điểm</h2>
        <div className="border-t border-ink">
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="flex justify-between gap-6 border-b border-rule py-4"
            >
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-28" />
              </div>
              <div className="flex flex-col items-end gap-2">
                <Skeleton className="h-4 w-12" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
