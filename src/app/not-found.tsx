import type { Metadata } from "next";

import { SiteFooter } from "@/components/shop/site-footer";
import { SiteHeader } from "@/components/shop/site-header";
import { NotFoundView } from "@/components/system/not-found-view";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
};

/**
 * Root 404: unmatched URLs and every notFound() without a closer boundary.
 * It replaces the (shop) layout, so it brings the header and footer itself.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex flex-1 flex-col">
        <NotFoundView />
      </main>
      <SiteFooter />
    </>
  );
}
