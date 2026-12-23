import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/shop/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SkipLink } from "@/components/ui/skip-link";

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
      <SkipLink />
      <header className="border-b border-ink bg-paper">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 lg:px-6">
          <Logo />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link
              href="/"
              className="inline-flex min-h-6 items-center rounded-xs px-2 py-2 text-sm font-medium text-ink underline-offset-4 hover:underline pointer-coarse:min-h-10"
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
