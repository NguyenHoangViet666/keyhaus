import { CartProvider } from "@/components/cart/cart-provider";
import { CompareBar } from "@/components/catalog/compare-bar";
import { PageSettle } from "@/components/motion/page-settle";
import { SiteFooter } from "@/components/shop/site-footer";
import { SiteHeader } from "@/components/shop/site-header";
import { SkipLink } from "@/components/ui/skip-link";
import { getCart } from "@/lib/data/cart";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  // Not awaited: it reads cookies, and the shell around it is prerendered.
  const cart = getCart();
  return (
    <CartProvider cart={cart}>
      <SkipLink />
      <SiteHeader />
      <main
        id="main"
        tabIndex={-1}
        // At least a screen high: the footer starts below the fold, so it does
        // not jump when a skeleton gives way to longer or shorter content.
        className="flex min-h-[calc(100dvh-8rem)] flex-1 flex-col focus:outline-none print:min-h-0"
      >
        {children}
      </main>
      <PageSettle />
      <SiteFooter />
      <CompareBar />
    </CartProvider>
  );
}
