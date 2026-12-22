import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import {
  ListingSkeleton,
  ListingView,
} from "@/components/catalog/listing-view";
import { categoryHref, shortCategoryName } from "@/components/shop/nav-data";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCategory,
  getCategorySlugs,
  getProductList,
} from "@/lib/data/catalog";
import type { CategoryDTO } from "@/lib/data/catalog-types";
import { slugParams } from "@/lib/ui/static-params";
import { parseCatalogQuery } from "@/lib/validation/catalog";

type Props = PageProps<"/c/[slug]">;

export async function generateStaticParams() {
  return slugParams(await getCategorySlugs());
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await getCategory((await params).slug);
  if (!category) return { title: "Không tìm thấy danh mục" };
  return {
    title: category.name,
    description: category.description,
    // Filters and pages are views of the same list.
    alternates: { canonical: categoryHref(category.slug) },
    openGraph: { title: category.name, description: category.description },
  };
}

export default function CategoryPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-16 lg:px-6 lg:pt-8 lg:pb-24">
      <Suspense fallback={<HeaderSkeleton />}>
        <CategoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <>
      <Skeleton className="h-5 w-48" />
      <Skeleton className="mt-6 h-10 w-72" />
      <Skeleton className="mt-3 mb-8 h-6 w-full max-w-lg" />
      <ListingSkeleton />
    </>
  );
}

async function CategoryContent({ params, searchParams }: Props) {
  const category = await getCategory((await params).slug);
  if (!category) notFound();
  return (
    <>
      <Breadcrumbs
        items={[
          ...(category.parent
            ? [
                {
                  label: category.parent.name,
                  href: categoryHref(category.parent.slug),
                },
              ]
            : []),
          { label: category.name },
        ]}
      />
      <header className="mt-6 mb-8 flex flex-col gap-3">
        <h1 className="text-3xl leading-tight sm:text-4xl">{category.name}</h1>
        {category.description ? (
          <p className="max-w-2xl text-base leading-7 text-ink-2">
            {category.description}
          </p>
        ) : null}
        {category.children.length > 0 ? (
          <ul className="flex flex-wrap gap-2 pt-1">
            {category.children.map((child) => (
              <li key={child.slug}>
                <Link
                  href={categoryHref(child.slug)}
                  className={buttonClasses({
                    variant: "secondary",
                    size: "sm",
                  })}
                >
                  {shortCategoryName(child.name, category.name)}
                  <span className="font-mono text-xs tabular">
                    {child.productCount}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </header>
      <Suspense fallback={<ListingSkeleton />}>
        <CategoryProducts category={category} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CategoryProducts({
  category,
  searchParams,
}: {
  category: CategoryDTO;
  searchParams: Props["searchParams"];
}) {
  // The search words belong to /search; here they would hide products.
  const query = { ...parseCatalogQuery(await searchParams), q: "" };
  const list = await getProductList({ categoryIds: category.scopeIds }, query);
  return (
    <ListingView
      pathname={categoryHref(category.slug)}
      query={query}
      list={list}
      empty={
        <EmptyState
          title={`${category.name} chưa có sản phẩm`}
          description="Hàng của danh mục này chưa lên kệ."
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
