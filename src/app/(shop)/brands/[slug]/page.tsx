import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import {
  ListingSkeleton,
  ListingView,
} from "@/components/catalog/listing-view";
import { brandHref } from "@/components/shop/nav-data";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrand, getBrands, getProductList } from "@/lib/data/catalog";
import type { BrandDTO } from "@/lib/data/catalog-types";
import { slugParams } from "@/lib/ui/static-params";
import { parseCatalogQuery } from "@/lib/validation/catalog";

type Props = PageProps<"/brands/[slug]">;

export async function generateStaticParams() {
  return slugParams((await getBrands()).map((brand) => brand.slug));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const brand = await getBrand((await params).slug);
  if (!brand) return { title: "Không tìm thấy thương hiệu" };
  return {
    title: brand.name,
    description: brand.description,
    alternates: { canonical: brandHref(brand.slug) },
    openGraph: { title: brand.name, description: brand.description },
  };
}

export default function BrandPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-16 lg:px-6 lg:pt-8 lg:pb-24">
      <Suspense
        fallback={
          <>
            <Skeleton className="h-5 w-48" />
            <Skeleton className="mt-6 h-10 w-72" />
            <Skeleton className="mt-3 mb-8 h-6 w-full max-w-lg" />
            <ListingSkeleton />
          </>
        }
      >
        <BrandContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BrandContent({ params, searchParams }: Props) {
  const brand = await getBrand((await params).slug);
  if (!brand) notFound();
  return (
    <>
      <Breadcrumbs items={[{ label: "Thương hiệu" }, { label: brand.name }]} />
      <header className="mt-6 mb-8 flex flex-col gap-3">
        {brand.logoUrl ? (
          <Image
            src={brand.logoUrl}
            alt=""
            width={192}
            height={64}
            className="h-16 w-48 border border-rule bg-photo object-contain"
          />
        ) : null}
        <h1 className="text-3xl leading-tight sm:text-4xl">{brand.name}</h1>
        {brand.description ? (
          <p className="max-w-2xl text-base leading-7 text-ink-2">
            {brand.description}
          </p>
        ) : null}
      </header>
      <Suspense fallback={<ListingSkeleton />}>
        <BrandProducts brand={brand} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function BrandProducts({
  brand,
  searchParams,
}: {
  brand: BrandDTO;
  searchParams: Props["searchParams"];
}) {
  // The page already is a brand filter.
  const query = { ...parseCatalogQuery(await searchParams), q: "", brands: [] };
  const list = await getProductList({ brandId: brand.id }, query);
  return (
    <ListingView
      pathname={brandHref(brand.slug)}
      query={query}
      list={list}
      empty={
        <EmptyState
          title={`${brand.name} chưa có sản phẩm nào đang bán`}
          action={
            <Link
              href="/search?sort=best_selling"
              className={buttonClasses({ variant: "secondary" })}
            >
              Xem hàng bán chạy
            </Link>
          }
        />
      }
    />
  );
}
