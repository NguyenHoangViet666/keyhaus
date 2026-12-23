import type { Metadata } from "next";

import { AccountNav } from "@/components/account/account-nav";

export const metadata: Metadata = {
  title: { default: "Tài khoản", template: "%s · Tài khoản · KeyHaus" },
  robots: { index: false, follow: false },
};

/**
 * /account/*: side menu + page. Static on purpose; every page checks the
 * session itself (requireUser) inside its own <Suspense> (PLAN 2.2, 7.4).
 */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12 lg:px-6 lg:py-12 print:block print:max-w-none print:p-0">
      <AccountNav />
      <div className="flex min-w-0 flex-col gap-8">{children}</div>
    </div>
  );
}
