"use client";

import { useEffect } from "react";

import { Logo } from "@/components/shop/logo";
import { ErrorView } from "@/components/system/error-view";

import { fontVariables } from "./fonts";
import "./globals.css";

/**
 * Replaces the root layout when it fails, so it brings its own <html>,
 * styles and fonts. Without next-themes here, the stored theme is applied
 * by hand; before that the OS preference (CSS media query) is used.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("theme");
      const dark =
        stored === "dark" ||
        ((stored === null || stored === "system") &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.classList.toggle("light", !dark);
    } catch {
      // Storage blocked: keep the OS preference.
    }
  }, []);

  return (
    <html lang="vi" className={fontVariables}>
      <body className="flex min-h-dvh flex-col bg-paper font-sans text-ink antialiased">
        <title>Lỗi · KeyHaus</title>
        <header className="border-b border-ink">
          <div className="mx-auto flex max-w-7xl px-4 py-3 lg:px-6">
            <Logo />
          </div>
        </header>
        <main className="flex flex-1 flex-col">
          <ErrorView error={error} retry={retry} />
        </main>
      </body>
    </html>
  );
}
