import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/shop/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Sign-in, sign-up and password pages: a slim header so the form is the
 * only thing on screen. Static: nothing here reads the session.
 */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xs focus:bg-signal focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-signal-ink"
      >
        Bỏ qua, tới nội dung chính
      </a>
      <header className="border-b border-ink bg-paper">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 lg:px-6">
          <Logo />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link
              href="/"
              className="rounded-xs px-2 py-2 text-sm font-medium text-ink underline-offset-4 hover:underline"
            >
              Về cửa hàng
            </Link>
          </div>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 flex-col focus:outline-none"
      >
        {children}
      </main>
      <footer className="border-t border-rule">
        <p className="mx-auto max-w-5xl px-4 py-6 text-xs leading-5 text-ink-2 lg:px-6">
          KeyHaus · Bàn phím cơ và đồ setup bàn làm việc
        </p>
      </footer>
    </>
  );
}
