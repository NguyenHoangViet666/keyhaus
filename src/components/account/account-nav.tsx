"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SubmitButton } from "@/components/ui/submit-button";
import { logoutAction } from "@/lib/actions/auth";
import { cn } from "@/lib/cn";

// TODO(phase-6..7): orders, addresses, returns and points pages join this
// list as they are built (PLAN 8.2).
const ACCOUNT_NAV = [
  { href: "/account", label: "Tổng quan" },
  { href: "/account/wishlist", label: "Yêu thích" },
  { href: "/account/profile", label: "Hồ sơ" },
  { href: "/account/password", label: "Đổi mật khẩu" },
] as const;

/** Side menu of /account/*: a ruled list, the current page marked in ink. */
export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Mục tài khoản" className="flex min-w-0 flex-col gap-4">
      <ul className="flex gap-0 overflow-x-auto border-b border-rule lg:flex-col lg:border-t lg:border-b-0">
        {ACCOUNT_NAV.map((item) => {
          const current = pathname === item.href;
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
