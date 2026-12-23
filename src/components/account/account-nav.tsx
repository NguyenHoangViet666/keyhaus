"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { SubmitButton } from "@/components/ui/submit-button";
import { logoutAction } from "@/lib/actions/auth";
import { cn } from "@/lib/cn";

// TODO(phase-7): the returns and points pages join this list (PLAN 8.2).
const ACCOUNT_NAV = [
  { href: "/account", label: "Tổng quan" },
  { href: "/account/orders", label: "Đơn hàng" },
  { href: "/account/addresses", label: "Địa chỉ" },
  { href: "/account/wishlist", label: "Yêu thích" },
  { href: "/account/profile", label: "Hồ sơ" },
  { href: "/account/password", label: "Đổi mật khẩu" },
] as const;

/** Side menu of /account/*: a ruled list, the current page marked in ink. */
export function AccountNav() {
  return (
    <nav
      aria-label="Mục tài khoản"
      className="flex min-w-0 flex-col gap-4 print:hidden"
    >
      {/* The path of a single order is not known when its shell is built. */}
      <Suspense fallback={<NavItems pathname={null} />}>
        <CurrentNavItems />
      </Suspense>
      <form action={logoutAction} className="hidden lg:block">
        <SubmitButton
          variant="ghost"
          size="sm"
          leadingIcon={<LogOut aria-hidden />}
          loadingLabel="Đang đăng xuất"
          className="px-3 text-ink-2 hover:text-ink"
        >
          Đăng xuất
        </SubmitButton>
      </form>
    </nav>
  );
}

function CurrentNavItems() {
  return <NavItems pathname={usePathname()} />;
}

function NavItems({ pathname }: { pathname: string | null }) {
  return (
    <ul className="flex gap-0 overflow-x-auto border-b border-rule lg:flex-col lg:border-t lg:border-b-0">
      {ACCOUNT_NAV.map((item) => {
        // One order belongs to "Đơn hàng"; the overview only to itself.
        const current =
          pathname === item.href ||
          (item.href !== "/account" && pathname?.startsWith(`${item.href}/`));
        return (
          <li key={item.href} className="shrink-0 lg:border-b lg:border-rule">
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex h-11 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 hover:bg-paper-2 focus-visible:-outline-offset-2 lg:border-b-0 lg:border-l-2",
                current
                  ? "border-ink text-ink"
                  : "border-transparent text-ink-2 hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
