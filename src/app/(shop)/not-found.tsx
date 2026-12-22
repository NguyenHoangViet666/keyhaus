import type { Metadata } from "next";

import { NotFoundView } from "@/components/system/not-found-view";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
};

/**
 * notFound() thrown by a shop page. It renders inside the (shop) layout, which
 * already has the header and footer; the root not-found.tsx brings its own.
 */
export default function ShopNotFound() {
  return <NotFoundView />;
}
