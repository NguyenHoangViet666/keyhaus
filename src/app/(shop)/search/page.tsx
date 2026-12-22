import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  ListingSkeleton,
  ListingView,
} from "@/components/catalog/listing-view";
import { categoryHref } from "@/components/shop/nav-data";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getCategoryTree, getProductList } from "@/lib/data/catalog";
import { parseCatalogQuery } from "@/lib/validation/catalog";

type Props = PageProps<"/search">;

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const { q } = parseCatalogQuery(await searchParams);
  return {
    title: q ? `Tìm “${q}”` : "Tất cả sản phẩm",
    // Result pages are endless combinations of the same products.
    robots: { index: false, follow: true },
  };
}

export default function SearchPage({ searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-16 lg:px-6 lg:pt-8 lg:pb-24">
      <Suspense
        fallback={
          <>
            <h1 className="mb-8 text-3xl leading-tight sm:text-4xl">
              Tìm sản phẩm
            </h1>
            <ListingSkeleton />
          </>
        }
      >
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchResults({ searchParams }: Pick<Props, "searchParams">) {
  const query = parseCatalogQuery(await searchParams);
  const list = await getProductList({}, query);
  const approximate = list.match === "some" || list.match === "substring";
  return (
    <>
      <header className="mb-8 flex flex-col gap-3">
        <h1 className="text-3xl leading-tight break-words sm:text-4xl">
          {query.q ? `Kết quả cho “${query.q}”` : "Tất cả sản phẩm"}
        </h1>
        {approximate && list.total > 0 ? (
          <p className="max-w-2xl text-base leading-7 text-ink-2">
            Không có sản phẩm nào khớp cả cụm từ. Dưới đây là những sản phẩm
            khớp một phần.
          </p>
        ) : null}
      </header>
      <ListingView
        pathname="/search"
        query={query}
        list={list}
        empty={<NothingFound q={query.q} />}
      />
    </>
  );
}

async function NothingFound({ q }: { q: string }) {
  const categories = await getCategoryTree();
  return (
    <EmptyState
      title={q ? `Không tìm thấy “${q}”` : "Cửa hàng chưa có sản phẩm nào"}
      description="Thử tên ngắn hơn, tên hãng hoặc layout, ví dụ “nordkey” hay “75%”. Gõ không dấu cũng tìm được."
      action={categories.map((category) => (
        <Link
          key={category.slug}
          href={categoryHref(category.slug)}
          className={buttonClasses({ variant: "secondary", size: "sm" })}
        >
          {category.name}
        </Link>
      ))}
    />
  );
}
