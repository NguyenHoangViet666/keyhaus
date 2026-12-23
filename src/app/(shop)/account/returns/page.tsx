import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { ReturnList } from "@/components/after-sales/return-list";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { listReturns } from "@/lib/data/after-sales";
import { RETURN_WINDOW_DAYS } from "@/lib/domain/returns";
import { parsePageParam } from "@/lib/ui/pagination";
import { returnCodeSchema } from "@/lib/validation/after-sales";

export const metadata: Metadata = { title: "Đổi trả" };

type Props = PageProps<"/account/returns">;

export default function ReturnsPage({ searchParams }: Props) {
  return (
    <>
      <AccountHeading
        title="Đổi trả"
        description={`Đơn đã giao đổi trả được trong ${RETURN_WINDOW_DAYS} ngày kể từ khi nhận hàng. Gửi yêu cầu từ trang của từng đơn.`}
      />
      <Suspense fallback={<ReturnsSkeleton />}>
        <Returns searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Returns({ searchParams }: Pick<Props, "searchParams">) {
  const { page, sent } = await searchParams;
  const user = await requireUser("/account/returns");
  const list = await listReturns(user.id, { page: parsePageParam(page) });

  if (list.total === 0) {
    return (
      <EmptyState
        title="Chưa có yêu cầu đổi trả nào"
        description="Mở đơn đã giao rồi bấm “Yêu cầu đổi trả”."
        action={
          <Link href="/account/orders" className={buttonClasses()}>
            Xem đơn hàng
          </Link>
        }
      />
    );
  }
  // The address can say anything: only a request of this customer counts.
  const code = returnCodeSchema.safeParse(sent);
  const justSent =
    code.success && list.items.some((item) => item.code === code.data);
  return (
    <div className="flex flex-col gap-6">
      {justSent ? (
        <Alert tone="ok" title={`Đã gửi yêu cầu ${code.data}`}>
          Shop xem xong sẽ báo lại qua email.
        </Alert>
      ) : null}
      <ReturnList returns={list.items} />
      <Pagination
        pathname="/account/returns"
        page={list.page}
        totalPages={list.pageCount}
      />
    </div>
  );
}

function ReturnsSkeleton() {
  return (
    <div aria-busy="true" className="border-t border-ink">
      <span className="sr-only">Đang tải yêu cầu đổi trả</span>
      {Array.from({ length: 2 }, (_, index) => (
        <div
          key={index}
          className="flex flex-col gap-4 border-b border-rule py-5"
        >
          <div className="flex items-center gap-4">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="h-6 w-20" />
          </div>
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-4 w-56 max-w-full" />
          <Skeleton className="h-10 w-96 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
      ))}
    </div>
  );
}
