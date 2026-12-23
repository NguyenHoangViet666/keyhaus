import type { Metadata } from "next";

import { CartProvider } from "@/components/cart/cart-provider";
import { SiteFooter } from "@/components/shop/site-footer";
import { SiteHeader } from "@/components/shop/site-header";
import { NotFoundView } from "@/components/system/not-found-view";
import { SkipLink } from "@/components/ui/skip-link";
import { getCart } from "@/lib/data/cart";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
};

/**
 * Root 404: unmatched URLs and every notFound() outside the (shop) group,
 * which has its own. No shop layout here, so it brings the header and footer.
 */
export default function NotFound() {
  const cart = getCart();
  return (
    <CartProvider cart={cart}>
      <SkipLink />
      <SiteHeader />
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 flex-col focus:outline-none"
      >
        <NotFoundView />
      </main>
      <SiteFooter />
    </CartProvider>
  );
}
