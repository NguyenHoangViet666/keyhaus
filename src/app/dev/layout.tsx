import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Everything under /dev (component gallery, later the dev mailbox) exists
 * only outside production (PLAN 13). `NODE_ENV` is inlined at build time, so
 * a production build prerenders these routes as 404.
 */
export default function DevLayout({ children }: LayoutProps<"/dev">) {
  if (process.env.NODE_ENV === "production") notFound();
  return <>{children}</>;
}
