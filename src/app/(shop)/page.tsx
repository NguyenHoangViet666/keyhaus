import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { FlashSaleStrip } from "@/components/catalog/flash-sale";
import { ProductGrid } from "@/components/catalog/product-grid";
import { RecentlyViewed } from "@/components/catalog/recently-viewed";
import { SectionHeading } from "@/components/catalog/section-heading";
import { LiveKeyboard } from "@/components/motion/live-keyboard";
import {
  brandHref,
  categoryHref,
  shortCategoryName,
} from "@/components/shop/nav-data";
import { cn } from "@/lib/cn";
import { getFlashSales, getHome } from "@/lib/data/catalog";
import type { BannerDTO, HomeDTO } from "@/lib/data/catalog-types";

export const metadata: Metadata = {
  title: { absolute: "KeyHaus · Bàn phím cơ và đồ setup bàn làm việc" },
  alternates: { canonical: "/" },
};

const section = "mx-auto w-full max-w-7xl px-4 lg:px-6";

/** The banner of the seed. Another picture from the admin stays a picture. */
const KEYBOARD_BANNER = "/seed/banner-hero-f75-pro.svg";

export default async function HomePage() {
  const [home, flash] = await Promise.all([getHome(), getFlashSales()]);
  return (
    <div className="flex flex-col gap-14 pb-16 lg:gap-20 lg:pb-24">
      <Hero hero={home.hero} categories={home.categories} />
      <FlashSaleStrip
        sales={flash.sales}
        asOf={flash.asOf}
        className={section}
      />
      {home.bestSellers.length > 0 ? (
        <section aria-labelledby="home-best" className={section}>
          <SectionHeading
            id="home-best"
            title="Bán chạy"
            href="/search?sort=best_selling"
            linkLabel="Xem tất cả sản phẩm"
          />
          <ProductGrid products={home.bestSellers} asOf={home.asOf} />
        </section>
      ) : null}
      <CategoryIndex categories={home.categories} />
      {home.newArrivals.length > 0 ? (
        <section aria-labelledby="home-new" className={section}>
          <SectionHeading
            id="home-new"
            title="Mới về"
            href="/search?sort=newest"
            linkLabel="Xem hàng mới"
          />
          <ProductGrid products={home.newArrivals} asOf={home.asOf} />
        </section>
      ) : null}
      {home.strip ? <StripBanner banner={home.strip} /> : null}
      <BrandIndex brands={home.brands} />
      <RecentlyViewed className={section} />
    </div>
  );
}

/**
 * Ruled block, not an overlay: banner photos come from the admin, so text
 * never sits on top of them. The artwork of a banner is on its right side.
 * Two columns only from xl, where the block has its full, fixed width: any
 * narrower and the photo would be cropped.
 */
function Hero({
  hero,
  categories,
}: {
  hero: BannerDTO[];
  categories: HomeDTO["categories"];
}) {
  const [main, second] = hero;
  const keyboards = categories.find((item) => item.children.length > 0);
  return (
    <div className="border-b border-ink">
      <div className="mx-auto grid max-w-7xl xl:grid-cols-[2fr_3fr] xl:px-6">
        <div className="flex flex-col border-rule xl:border-l">
          <div className="flex flex-1 flex-col justify-center gap-4 px-4 py-8 lg:px-6 xl:px-8">
            <h1 className="text-4xl leading-[1.08] sm:text-5xl">
              Bàn phím cơ và đồ setup cho bàn làm việc
            </h1>
            <p className="max-w-md text-base leading-7 text-ink-2">
              Chọn theo layout, switch và kết nối. Sản phẩm nào cũng có bảng
              thông số để so trước khi mua.
            </p>
            {keyboards ? (
              <ul className="flex flex-wrap gap-2 pt-1">
                {keyboards.children.map((child) => (
                  <li key={child.slug}>
                    <Link
                      href={categoryHref(child.slug)}
                      className="inline-flex h-10 press items-center rounded-xs border border-ink px-3 font-mono text-sm hover:bg-ink hover:text-paper"
                    >
                      <span className="sr-only">{keyboards.name} </span>
                      {shortCategoryName(child.name, keyboards.name)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {second ? (
            <HeroBanner
              banner={second}
              className="border-t border-rule"
              imageClassName="h-32 sm:h-40 xl:h-28"
              sizes="(min-width: 1280px) 500px, 100vw"
            />
          ) : null}
        </div>
        {main ? (
          <HeroBanner
            banner={main}
            eager
            className="border-t border-rule max-xl:order-first max-xl:border-t-0 xl:border-x xl:border-t-0"
            imageClassName="h-56 sm:h-80 xl:h-auto xl:min-h-[24rem] xl:flex-1"
            sizes="(min-width: 1280px) 1200px, 160vw"
          />
        ) : null}
      </div>
    </div>
  );
}

function HeroBanner({
  banner,
  eager = false,
  className,
  imageClassName,
  sizes,
}: {
  banner: BannerDTO;
  eager?: boolean;
  className?: string;
  imageClassName: string;
  sizes: string;
}) {
  return (
    <Link
      href={banner.linkUrl}
      className={cn(
        "group flex flex-col focus-visible:-outline-offset-2",
        className,
      )}
    >
      <span
        className={cn(
          "relative block overflow-hidden bg-paper-2",
          imageClassName,
        )}
      >
        <Image
          src={banner.imageUrl}
          alt=""
          fill
          sizes={sizes}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          className="object-cover object-right"
        />
        {banner.imageUrl === KEYBOARD_BANNER ? <LiveKeyboard /> : null}
      </span>
      <span className="flex items-center justify-between gap-4 border-t border-rule px-4 py-4 transition-colors duration-150 group-hover:bg-paper-2 lg:px-6 xl:px-8">
        <span className="flex flex-col gap-0.5">
          <span
            className={cn(
              "font-bold tracking-tight",
              eager ? "text-xl sm:text-2xl" : "text-lg",
            )}
          >
            {banner.title}
          </span>
          {banner.subtitle ? (
            <span className="text-sm leading-6 text-ink-2">
              {banner.subtitle}
            </span>
          ) : null}
        </span>
        <ArrowRight
          aria-hidden
          className="size-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1.5"
        />
      </span>
    </Link>
  );
}

function CategoryIndex({ categories }: { categories: HomeDTO["categories"] }) {
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="home-categories" className={section}>
      <SectionHeading id="home-categories" title="Danh mục" />
      <ul className="grid border-t border-l border-rule sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <li
            key={category.slug}
            className="flex min-w-0 border-r border-b border-rule"
          >
            <Link
              href={categoryHref(category.slug)}
              className="flex flex-1 items-center gap-4 p-3 transition-colors duration-150 hover:bg-paper-2 focus-visible:-outline-offset-2 sm:p-4"
            >
              <span className="relative aspect-[4/3] w-28 shrink-0 border border-rule bg-photo">
                {category.image ? (
                  <Image
                    src={category.image.url}
                    alt=""
                    fill
                    sizes="112px"
                    className="object-contain"
                  />
                ) : null}
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-lg leading-6 font-bold tracking-tight">
                  {category.name}
                </span>
                <span className="font-mono text-xs leading-5 text-ink-2 tabular">
                  {category.productCount} sản phẩm
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StripBanner({ banner }: { banner: BannerDTO }) {
  return (
    <div className={section}>
      <Link
        href={banner.linkUrl}
        className="group flex items-stretch border border-ink transition-colors duration-150 hover:bg-paper-2"
      >
        <span className="flex flex-1 flex-col gap-1 px-4 py-4 sm:px-6">
          <span className="text-lg leading-7 font-bold tracking-tight">
            {banner.title}
          </span>
          {banner.subtitle ? (
            <span className="text-sm leading-6 text-ink-2">
              {banner.subtitle}
            </span>
          ) : null}
        </span>
        <span className="relative hidden w-2/5 border-l border-ink bg-paper-2 sm:block">
          <Image
            src={banner.imageUrl}
            alt=""
            fill
            sizes="80vw"
            className="object-cover object-right"
          />
        </span>
      </Link>
    </div>
  );
}

function BrandIndex({ brands }: { brands: HomeDTO["brands"] }) {
  if (brands.length === 0) return null;
  return (
    <section aria-labelledby="home-brands" className={section}>
      <SectionHeading id="home-brands" title="Thương hiệu" />
      <ul className="grid border-t border-l border-rule sm:grid-cols-2 lg:grid-cols-3">
        {brands.map((brand) => (
          <li
            key={brand.slug}
            className="flex min-w-0 border-r border-b border-rule"
          >
            <Link
              href={brandHref(brand.slug)}
              className="flex flex-1 flex-col gap-2 p-5 transition-colors duration-150 hover:bg-paper-2 focus-visible:-outline-offset-2"
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-xl leading-7 font-bold tracking-tight">
                  {brand.name}
                </span>
                <span className="font-mono text-xs text-ink-2 tabular">
                  {brand.productCount} sản phẩm
                </span>
              </span>
              {brand.description ? (
                <span className="text-sm leading-6 text-ink-2">
                  {brand.description}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
