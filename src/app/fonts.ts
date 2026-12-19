import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";

/**
 * PLAN 2.1 / 10.2: Be Vietnam Pro for text, JetBrains Mono for prices, SKUs
 * and spec tables. The `vietnamese` subset carries the stacked diacritics.
 * Exposed as CSS variables consumed by `--font-sans` / `--font-mono`.
 */
export const fontSans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export const fontMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const fontVariables = `${fontSans.variable} ${fontMono.variable}`;
