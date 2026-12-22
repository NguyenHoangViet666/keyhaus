import type { Metadata, Viewport } from "next";

import { ThemeProvider } from "@/components/theme/theme-provider";
import { ToastProvider } from "@/components/ui/toast";
import { getEnv } from "@/lib/env";

import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  // Canonical and Open Graph links are written as paths and resolved here.
  metadataBase: new URL(getEnv().APP_URL),
  title: {
    default: "KeyHaus",
    template: "%s · KeyHaus",
  },
  description: "Bàn phím cơ, switch, keycap và đồ setup bàn làm việc.",
  applicationName: "KeyHaus",
  openGraph: { siteName: "KeyHaus", locale: "vi_VN", type: "website" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f0e8" },
    { media: "(prefers-color-scheme: dark)", color: "#121211" },
  ],
  colorScheme: "light dark",
};

// No cookies/headers here: the theme is applied by next-themes' inline script,
// so every route can keep a static shell (PLAN 2.2).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={fontVariables} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col bg-paper font-sans text-ink antialiased">
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
