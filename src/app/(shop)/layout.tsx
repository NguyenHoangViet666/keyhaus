import { CartProvider } from "@/components/cart/cart-provider";
import { CompareBar } from "@/components/catalog/compare-bar";
import { SiteFooter } from "@/components/shop/site-footer";
import { SiteHeader } from "@/components/shop/site-header";
import { getCart } from "@/lib/data/cart";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  // Not awaited: it reads cookies, and the shell around it is prerendered.
  const cart = getCart();
  return (
    <CartProvider cart={cart}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xs focus:bg-signal focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-signal-ink"
      >
        Bỏ qua, tới nội dung chính
      </a>
      <SiteHeader />
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 flex-col focus:outline-none"
      >
        {children}
      </main>
      <SiteFooter />
      <CompareBar />
    </CartProvider>
  );
}
