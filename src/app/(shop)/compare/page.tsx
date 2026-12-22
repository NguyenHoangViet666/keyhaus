import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { ProductCardPrice } from "@/components/catalog/card-price";
import {
  CompareFromStorage,
  CompareRemove,
} from "@/components/catalog/compare-controls";
import { ProductGridSkeleton } from "@/components/catalog/product-grid";
import { productHref } from "@/components/shop/nav-data";
import { Rating } from "@/components/ui/rating";
import { cn } from "@/lib/cn";
import { getCompare } from "@/lib/data/catalog";
import type { CompareDTO } from "@/lib/data/catalog-types";
import { MAX_COMPARE } from "@/lib/domain/compare";
import { parseIdList } from "@/lib/validation/catalog";

export const metadata: Metadata = {
  title: "So sánh sản phẩm",
  robots: { index: false, follow: true },
};

type Props = PageProps<"/compare">;

export default function ComparePage({ searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 lg:px-6 lg:pt-12 lg:pb-24">
      <header className="mb-8 flex flex-col gap-3">
        <h1 className="text-3xl leading-tight sm:text-4xl">So sánh sản phẩm</h1>
        <p className="max-w-2xl text-base leading-7 text-ink-2">
          Dòng nền đậm là dòng có khác biệt. So được tối đa {MAX_COMPARE} sản
          phẩm một lần.
        </p>
      </header>
      <Suspense fallback={<ProductGridSkeleton count={3} columnCount={3} />}>
        <CompareContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CompareContent({ searchParams }: Pick<Props, "searchParams">) {
  const ids = parseIdList((await searchParams).ids, MAX_COMPARE);
  if (ids.length === 0) return <CompareFromStorage />;
  const compare = await getCompare(ids);
  if (compare.products.length === 0) return <CompareFromStorage />;
  return <CompareTable compare={compare} />;
}

function CompareTable({ compare }: { compare: CompareDTO }) {
  const { products, groups, asOf } = compare;
  const differs = (values: ReadonlyArray<string | number>) =>
    new Set(values).size > 1;
  const columns = products.length + 1;

  return (
    <div
      role="region"
      aria-label="Bảng so sánh"
      tabIndex={0}
      // `relative` keeps the sr-only (absolute) texts inside the scroll area.
      className="relative overflow-x-auto border border-rule focus-visible:outline-offset-0"
    >
      <table
        className={cn(
          "w-full table-fixed border-collapse text-left text-sm",
          products.length === 3
            ? "min-w-[44rem]"
            : products.length === 2
              ? "min-w-[32rem]"
              : null,
        )}
      >
        <colgroup>
          <col className="w-28 sm:w-44" />
        </colgroup>
        <thead>
          <tr className="border-b border-ink">
            <th
              scope="col"
              className="sticky left-0 z-20 bg-paper px-3 py-3 align-bottom eyebrow text-ink-2"
            >
              Sản phẩm
            </th>
            {products.map((product) => (
              <th
                key={product.id}
                scope="col"
                className="relative border-l border-rule p-0 align-top font-normal"
              >
                <CompareRemove
                  productId={product.id}
                  productName={product.name}
                  remaining={products
                    .filter((other) => other.id !== product.id)
                    .map((other) => other.id)}
                />
                <span className="relative block aspect-[4/3] border-b border-rule bg-photo">
                  {product.image ? (
                    <Image
                      src={product.image.url}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 30vw, 50vw"
                      className="object-contain"
                    />
                  ) : null}
                </span>
                <span className="flex flex-col gap-1 p-3 sm:p-4">
                  <span className="eyebrow text-ink-2">
                    {product.brandName}
                  </span>
                  <Link
                    href={productHref(product.slug)}
                    className="text-base leading-6 font-semibold underline-offset-4 hover:underline"
                  >
                    {product.name}
                  </Link>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <Row
            label="Giá"
            different={differs(products.map((product) => product.price.price))}
          >
            {products.map((product) => (
              <Cell key={product.id}>
                <ProductCardPrice
                  price={product.price}
                  flash={product.flash}
                  asOf={asOf}
                />
              </Cell>
            ))}
          </Row>
          <Row
            label="Đánh giá"
            different={differs(products.map((product) => product.ratingAvg))}
          >
            {products.map((product) => (
              <Cell key={product.id}>
                {product.ratingCount > 0 ? (
                  <Rating
                    value={product.ratingAvg}
                    count={product.ratingCount}
                    showValue
                  />
                ) : (
                  <span className="text-ink-2">Chưa có</span>
                )}
              </Cell>
            ))}
          </Row>
          <Row
            label="Tình trạng"
            different={differs(
              products.map((product) => String(product.inStock)),
            )}
          >
            {products.map((product) => (
              <Cell key={product.id}>
                {product.inStock ? "Còn hàng" : "Hết hàng"}
              </Cell>
            ))}
          </Row>
          <Row
            label="Danh mục"
            different={differs(products.map((product) => product.categoryName))}
          >
            {products.map((product) => (
              <Cell key={product.id}>{product.categoryName}</Cell>
            ))}
          </Row>
        </tbody>
        {groups.map((group) => (
          <tbody key={group.name}>
            <tr className="border-y border-rule">
              <th scope="colgroup" colSpan={columns} className="px-3 pt-5 pb-2">
                <span className="sticky left-3 eyebrow text-ink-2">
                  {group.name}
                </span>
              </th>
            </tr>
            {group.rows.map((row) => (
              <Row
                key={row.label}
                label={row.label}
                different={products.length > 1 && row.different}
              >
                {row.values.map((value, index) => (
                  <Cell key={products[index]?.id ?? index}>
                    {value === null ? (
                      <span className="text-ink-2">Không ghi</span>
                    ) : (
                      <span className="font-mono text-[13px] leading-5">
                        {value}
                      </span>
                    )}
                  </Cell>
                ))}
              </Row>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function Row({
  label,
  different,
  children,
}: {
  label: string;
  different: boolean;
  children: ReactNode;
}) {
  return (
    <tr
      className={cn(
        "border-b border-rule last:border-b-0",
        different ? "bg-paper-2" : "bg-paper",
      )}
    >
      <th
        scope="row"
        className={cn(
          "sticky left-0 z-10 bg-inherit px-3 py-3 align-top font-normal",
          different ? "font-semibold text-ink" : "text-ink-2",
        )}
      >
        {label}
        {different ? <span className="sr-only"> (khác nhau)</span> : null}
      </th>
      {children}
    </tr>
  );
}

function Cell({ children }: { children: ReactNode }) {
  return (
    <td className="border-l border-rule px-3 py-3 align-top break-words sm:px-4">
      {children}
    </td>
  );
}
