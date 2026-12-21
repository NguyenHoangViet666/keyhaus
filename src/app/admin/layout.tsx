import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Logo } from "@/components/shop/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";

export const metadata: Metadata = {
  title: { default: "Quản trị", template: "%s · Quản trị · KeyHaus" },
  robots: { index: false, follow: false },
};

/**
 * Admin shell. Customers get a 404 and anonymous visitors the login page
 * (PLAN 7.4, 7.5); the check runs behind <Suspense> because it reads the
 * session. Each admin page and action still calls requireRole itself.
 * TODO(phase-8): sidebar, dashboard and the admin sections (PLAN 8.4).
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <header className="border-b border-ink bg-ink text-paper">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <Logo className="text-paper" />
            <span className="eyebrow text-paper">Quản trị</span>
          </div>
          <Link
            href="/"
            className="rounded-xs px-2 py-2 text-sm font-medium text-paper underline-offset-4 hover:underline"
          >
            Về cửa hàng
          </Link>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 flex-col focus:outline-none"
      >
        <Suspense fallback={<AdminSkeleton />}>
          <StaffOnly>{children}</StaffOnly>
        </Suspense>
      </main>
    </>
  );
}

async function StaffOnly({ children }: { children: ReactNode }) {
  await requireRole(STAFF_ROLES, "/admin");
  return <>{children}</>;
}

function AdminSkeleton() {
  return (
    <div
      aria-busy="true"
      className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 lg:px-6"
    >
      <span className="sr-only">Đang tải trang quản trị</span>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
