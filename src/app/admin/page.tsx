import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";

export const metadata: Metadata = {
  title: "Bảng điều khiển",
};

const ROLE_LABELS = {
  staff: "Nhân viên",
  admin: "Quản trị viên",
  customer: "Khách hàng",
} as const;

/** TODO(phase-8): revenue, orders, top products, low stock (PLAN 8.4). */
export default function AdminHomePage() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 lg:px-6">
      <p className="eyebrow text-ink-2">Bảng điều khiển</p>
      <Suspense fallback={<Skeleton className="h-16 w-80" />}>
        <Greeting />
      </Suspense>
      <p className="max-w-2xl text-sm leading-6 text-ink-2">
        Các mục quản lý đơn hàng, sản phẩm, kho và khách hàng chưa có trong bản
        này.
      </p>
    </div>
  );
}

async function Greeting() {
  // The layout already checked; pages check again (PLAN 7.4).
  const user = await requireRole(STAFF_ROLES, "/admin");
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-3xl leading-tight">Chào {user.fullName}</h1>
      <p className="font-mono text-sm text-ink-2">
        {ROLE_LABELS[user.role]} · {user.email}
      </p>
    </div>
  );
}
