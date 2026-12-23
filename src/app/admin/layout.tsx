import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AdminMenuButton, AdminSidebar } from "@/components/admin/admin-nav";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { navGroupsFor } from "@/components/admin/nav-items";
import { UploadLimitProvider } from "@/components/admin/upload-limit";
import { Logo } from "@/components/shop/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SubmitButton } from "@/components/ui/submit-button";
import { logoutAction } from "@/lib/actions/auth";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import { ROLE_LABELS } from "@/lib/domain/people-admin";
import { getEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: { default: "Quản trị", template: "%s · Quản trị · KeyHaus" },
  robots: { index: false, follow: false },
};

/**
 * Admin shell. Customers get a 404 and anonymous visitors the login page
 * (PLAN 7.4, 7.5); the check runs behind <Suspense> because it reads the
 * session. It only decides what the frame shows: every admin page, action
 * and route handler calls requireRole itself.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <main id="main" className="w-full flex-1 px-4 pt-20 pb-6 lg:px-8">
          <AdminSkeleton />
        </main>
      }
    >
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const user = await requireRole(STAFF_ROLES, "/admin");
  const groups = navGroupsFor(user.role);
  const headerLink =
    "rounded-xs px-2 py-2 text-sm font-medium text-paper underline-offset-4 hover:underline";

  return (
    <UploadLimitProvider megabytes={getEnv().UPLOAD_MAX_MB}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-paper focus:px-4 focus:py-2 focus:text-ink"
      >
        Đến nội dung chính
      </a>
      <header className="bg-ink text-paper [&_:focus-visible]:outline-paper">
        <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <AdminMenuButton groups={groups} />
            <Logo className="text-paper max-sm:[&>span:last-child]:sr-only" />
          </div>
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            <p className="flex min-w-0 flex-col items-end px-1 text-right leading-4">
              <span className="max-w-32 truncate text-sm font-medium sm:max-w-60">
                {user.fullName}
              </span>
              <span className="font-mono text-xs">
                {ROLE_LABELS[user.role]}
              </span>
            </p>
            <ThemeToggle className="text-paper hover:text-ink" />
            <Link href="/" className={`${headerLink} max-md:hidden`}>
              Về cửa hàng
            </Link>
            <form action={logoutAction} className="max-md:hidden">
              <SubmitButton
                variant="ghost"
                size="sm"
                loadingLabel="Đang đăng xuất"
                className="text-paper hover:text-ink"
              >
                Đăng xuất
              </SubmitButton>
            </form>
          </div>
        </div>
      </header>
      <div className="flex flex-1 items-stretch">
        <AdminSidebar groups={groups} />
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 pt-6 pb-16 focus:outline-none lg:px-8"
        >
          {children}
        </main>
      </div>
    </UploadLimitProvider>
  );
}
