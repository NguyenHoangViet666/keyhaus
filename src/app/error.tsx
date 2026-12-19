"use client";

import { Logo } from "@/components/shop/logo";
import { ErrorView } from "@/components/system/error-view";

/**
 * Catches errors from any layout below the root (including the shop header).
 * The header itself may be what broke, so only the logo is shown.
 */
export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <>
      <header className="border-b border-ink">
        <div className="mx-auto flex max-w-7xl px-4 py-3 lg:px-6">
          <Logo />
        </div>
      </header>
      <main id="main" className="flex flex-1 flex-col">
        <ErrorView error={error} retry={retry} />
      </main>
    </>
  );
}
