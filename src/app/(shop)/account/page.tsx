import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { LogoutButton } from "@/components/account/logout-button";
import { OrderList } from "@/components/orders/order-list";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import { listOrders, settleBeforeReading } from "@/lib/data/orders";
import { formatDateVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import { formatPoints, pointsToVnd } from "@/lib/domain/points";

export const metadata: Metadata = {
  title: "Tổng quan",
};

const RECENT_ORDERS = 3;

export default function AccountPage() {
  return (
    <>
      <AccountHeading title="Tổng quan" />
      <Suspense fallback={<OverviewSkeleton />}>
        <Overview />
      </Suspense>
    </>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Đang tải thông tin tài khoản</span>
      <Skeleton className="h-7 w-64" />
      <div className="grid gap-px sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-20" />
        ))}
      </div>
    </div>
  );
}

async function Overview() {
  const user = await requireUser("/account");
  await settleBeforeReading(user.id, new Date());
  const recent = await listOrders(user.id, { perPage: RECENT_ORDERS });
  const isStaff = (STAFF_ROLES as ReadonlyArray<string>).includes(user.role);
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: "Email", value: user.email, mono: true },
    {
      label: "Số điện thoại",
      value: user.phone ?? "Chưa có",
      mono: Boolean(user.phone),
    },
    {
      label: "Điểm thưởng",
      value: `${formatPoints(user.pointsBalance)} · ${formatVnd(pointsToVnd(user.pointsBalance))}`,
      mono: true,
    },
    { label: "Thành viên từ", value: formatDateVN(user.createdAt), mono: true },
  ];

  return (
    <div className="flex flex-col gap-8">
      <p className="text-xl leading-8 font-semibold">Chào {user.fullName}.</p>

      <dl className="grid border-t border-l border-rule sm:grid-cols-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex flex-col gap-1 border-r border-b border-rule p-4"
          >
            <dt className="eyebrow text-ink-2">{row.label}</dt>
            <dd
              className={
                row.mono
                  ? "font-mono text-sm leading-6 tabular"
                  : "text-sm leading-6"
              }
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/account/profile"
          className={buttonClasses({ variant: "secondary" })}
        >
          Sửa hồ sơ
        </Link>
        <Link
          href="/account/password"
          className={buttonClasses({ variant: "secondary" })}
        >
          Đổi mật khẩu
        </Link>
        {isStaff ? (
          <Link href="/admin" className={buttonClasses({ variant: "primary" })}>
            Vào trang quản trị
            <ArrowRight aria-hidden />
          </Link>
        ) : null}
      </div>

      <section aria-labelledby="recent-orders" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="recent-orders" className="text-xl leading-7">
            Đơn gần đây
          </h2>
          {recent.total > 0 ? (
            <Link
              href="/account/orders"
              className="text-sm underline underline-offset-4"
            >
              Tất cả {recent.total} đơn
            </Link>
          ) : null}
        </div>
        {recent.total > 0 ? (
          <OrderList orders={recent.orders} />
        ) : (
          <p className="text-sm leading-6 text-ink-2">Bạn chưa đặt đơn nào.</p>
        )}
      </section>

      <LogoutButton className="border-t border-rule pt-6 lg:hidden" />
    </div>
  );
}
