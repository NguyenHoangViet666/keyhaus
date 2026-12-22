import { Heart, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { ThemeToggle } from "@/components/theme/theme-toggle";
import { getCategoryTree } from "@/lib/data/catalog";

import { HeaderAccount, HeaderAccountFallback } from "./header-account";
import { HeaderIconLink } from "./header-icon-link";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { categoryHref } from "./nav-data";
import { SearchForm } from "./search-form";

/**
 * Storefront header: logo, category menu (cached, tag `catalog`), search,
 * account/wishlist/cart.
 * The signed-in state renders inside <Suspense> so the rest of the header
 * stays in the prerendered shell (PLAN 2.2); the cart count (Phase 5) will
 * do the same.
 */
export async function SiteHeader() {
  const categories = await getCategoryTree();
  return (
    <>
      <section
        aria-label="Chính sách giao hàng"
        className="border-b border-ink bg-ink px-4 py-2 text-center eyebrow text-paper"
      >
        Miễn phí giao hàng cho đơn từ 1.000.000₫
        <span className="hidden sm:inline"> · Đổi trả trong 7 ngày</span>
      </section>
      <header className="z-30 border-b border-ink bg-paper lg:sticky lg:top-0">
        <div className="mx-auto grid max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-3 px-4 py-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-8 lg:px-6">
          <div className="flex items-center gap-1">
            <MobileMenu categories={categories} />
            <Logo />
          </div>

          <SearchForm
            id="site-search"
            label="Tìm sản phẩm"
            className="col-span-3 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:max-w-xl"
          />

          <div className="col-start-3 row-start-1 flex items-center justify-self-end">
            <ThemeToggle className="hidden lg:inline-flex" />
            <Suspense fallback={<HeaderAccountFallback />}>
              <HeaderAccount />
            </Suspense>
            <HeaderIconLink
              href="/account/wishlist"
              label="Yêu thích"
              className="hidden sm:inline-flex"
            >
              <Heart aria-hidden />
            </HeaderIconLink>
            <HeaderIconLink
              href="/cart"
              label="Giỏ hàng"
              className="-mr-2 lg:mr-0"
            >
              <ShoppingBag aria-hidden />
            </HeaderIconLink>
          </div>
        </div>

        <nav
          aria-label="Danh mục sản phẩm"
          className="hidden border-t border-rule lg:block"
        >
          <ul className="mx-auto flex max-w-7xl px-6">
            {categories.map((category) => (
              <li
                key={category.slug}
                className="border-r border-rule first:border-l"
              >
                <Link
                  href={categoryHref(category.slug)}
                  className="flex h-11 items-center px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-paper-2 focus-visible:-outline-offset-2"
                >
                  {category.name}
                </Link>
              </li>
            ))}
            <li className="ml-auto border-x border-rule">
              <Link
                href="/flash-sale"
                className="flex h-11 items-center gap-2 px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-paper-2 focus-visible:-outline-offset-2"
              >
                <span
                  aria-hidden
                  className="inline-block size-2 rounded-xs bg-signal"
                />
                Flash sale
              </Link>
            </li>
          </ul>
        </nav>
      </header>
    </>
  );
}
