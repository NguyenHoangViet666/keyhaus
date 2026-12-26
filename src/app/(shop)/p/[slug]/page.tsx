import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AskForm } from "@/components/after-sales/ask-form";
import { OwnReview } from "@/components/after-sales/own-review";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { CARD_SIZES } from "@/components/catalog/card-photo";
import { Markdown } from "@/components/catalog/markdown";
import { ProductGrid } from "@/components/catalog/product-grid";
import { ProductReviews } from "@/components/catalog/product-reviews";
import { ProductView } from "@/components/catalog/product-view";
import {
  RecentlyViewed,
  RecordView,
} from "@/components/catalog/recently-viewed";
import { SectionHeading } from "@/components/catalog/section-heading";
import { LandingPhoto } from "@/components/motion/photo-flight";
import {
  brandHref,
  categoryHref,
  productHref,
} from "@/components/shop/nav-data";
import { buttonClasses } from "@/components/ui/button";
import { Rating } from "@/components/ui/rating";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/dal";
import { getReviewBox, listWaitingQuestions } from "@/lib/data/after-sales";
import {
  getProduct,
  getProductSlugs,
  getQuestions,
  getRelatedProducts,
  getReviews,
} from "@/lib/data/catalog";
import type { ProductDetailDTO, QuestionDTO } from "@/lib/data/catalog-types";
import { getProductViewer } from "@/lib/data/viewer";
import { formatDateVN } from "@/lib/domain/datetime";
import { getEnv } from "@/lib/env";
import { productJsonLd } from "@/lib/ui/product-json-ld";
import { slugParams } from "@/lib/ui/static-params";

type Props = PageProps<"/p/[slug]">;

export async function generateStaticParams() {
  return slugParams(await getProductSlugs());
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Không tìm thấy sản phẩm" };
  const [image] = product.images;
  const title =
    product.seoTitle ??
    (product.name.includes(product.brand.name)
      ? product.name
      : `${product.name} · ${product.brand.name}`);
  const description = product.seoDescription ?? product.shortDescription;
  return {
    title,
    description,
    // `?v=SKU` opens another variant of the same page.
    alternates: { canonical: productHref(product.slug) },
    openGraph: {
      title,
      description,
      url: productHref(product.slug),
      images: image
        ? [{ url: image.url, width: image.width, height: image.height }]
        : undefined,
    },
  };
}

export default function ProductPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-16 lg:px-6 lg:pt-8 lg:pb-24">
      <Suspense fallback={<ProductSkeleton />}>
        <ProductContent params={params} />
      </Suspense>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Đang tải sản phẩm</span>
      <Skeleton className="h-5 w-72" />
      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
        <div className="relative border border-rule">
          <Skeleton className="aspect-[4/3]" />
          <LandingPhoto sizes={CARD_SIZES} />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-4/5" />
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-9 w-44" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    </div>
  );
}

async function ProductContent({ params }: Pick<Props, "params">) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();

  const [reviews, questions, related] = await Promise.all([
    getReviews(product.id, null, 1),
    getQuestions(product.id),
    getRelatedProducts(product.id, product.category.id),
  ]);
  // Not awaited: the session is read while the static page is already shown.
  const viewer = getProductViewer(product.id);
  const { category } = product;
  const categoryPage = category.hasPage
    ? categoryHref(category.slug)
    : undefined;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          // Escaped "<" keeps product text from closing the script tag.
          __html: JSON.stringify(
            productJsonLd(product, getEnv().APP_URL),
          ).replace(/</g, "\\u003c"),
        }}
      />
      <RecordView productId={product.id} />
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
          { label: category.name, href: categoryPage },
          { label: product.name },
        ]}
      />

      <div className="mt-6">
        <ProductView
          product={{
            id: product.id,
            name: product.name,
            images: product.images,
            variants: product.variants,
            asOf: product.asOf,
          }}
          viewer={viewer}
          heading={<Heading product={product} />}
        />
      </div>

      <div className="mt-14 grid items-start gap-12 lg:mt-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section aria-labelledby="mo-ta">
          <SectionHeading id="mo-ta" title="Mô tả" />
          <Markdown source={product.description} />
        </section>
        {product.specs.length > 0 ? (
          <section aria-labelledby="thong-so">
            <SectionHeading id="thong-so" title="Thông số" />
            <SpecTable specs={product.specs} name={product.name} />
          </section>
        ) : null}
      </div>

      <section
        id="danh-gia"
        aria-labelledby="danh-gia-tieu-de"
        className="mt-14 scroll-mt-32 border-t border-ink pt-8 lg:mt-20"
      >
        <SectionHeading id="danh-gia-tieu-de" title="Đánh giá" />
        {/* Nothing is reserved for it: most visitors have no box. */}
        <Suspense fallback={null}>
          <ReviewBox product={{ id: product.id, name: product.name }} />
        </Suspense>
        <ProductReviews
          key={product.id}
          productId={product.id}
          ratingAvg={product.ratingAvg}
          initial={reviews}
        />
      </section>

      <section
        aria-labelledby="hoi-dap"
        className="mt-14 border-t border-ink pt-8 lg:mt-20"
      >
        <SectionHeading id="hoi-dap" title="Hỏi đáp" />
        <Questions questions={questions} />
        <div className="mt-8 max-w-2xl">
          <Suspense fallback={<Skeleton className="h-40" />}>
            <AskBox productId={product.id} slug={product.slug} />
          </Suspense>
        </div>
      </section>

      {related.items.length > 0 ? (
        <section
          aria-labelledby="cung-danh-muc"
          className="mt-14 border-t border-ink pt-8 lg:mt-20"
        >
          <SectionHeading
            id="cung-danh-muc"
            title={`${category.name} khác`}
            href={categoryPage}
            linkLabel="Xem cả danh mục"
          />
          <ProductGrid products={related.items} asOf={related.asOf} />
        </section>
      ) : null}

      <RecentlyViewed
        excludeId={product.id}
        className="mt-14 border-t border-ink pt-8 lg:mt-20"
      />
    </>
  );
}

function Heading({ product }: { product: ProductDetailDTO }) {
  return (
    <div className="flex flex-col gap-3">
      <Link
        href={brandHref(product.brand.slug)}
        className="inline-flex min-h-6 items-center self-start eyebrow text-ink-2 underline-offset-4 hover:text-ink hover:underline pointer-coarse:min-h-10"
      >
        {product.brand.name}
      </Link>
      <h1 className="text-3xl leading-tight sm:text-4xl">{product.name}</h1>
      {product.shortDescription ? (
        <p className="text-base leading-7 text-ink-2">
          {product.shortDescription}
        </p>
      ) : null}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {product.ratingCount > 0 ? (
          <a
            href="#danh-gia"
            className="inline-flex min-h-6 items-center underline-offset-4 hover:underline"
          >
            <Rating
              value={product.ratingAvg}
              count={product.ratingCount}
              showValue
            />
          </a>
        ) : (
          <span className="text-ink-2">Chưa có đánh giá</span>
        )}
        {product.soldCount > 0 ? (
          <span className="text-ink-2">
            Đã bán{" "}
            <span className="font-mono tabular">
              {product.soldCount.toLocaleString("vi-VN")}
            </span>
          </span>
        ) : null}
      </p>
    </div>
  );
}

/** Datasheet: groups as headings, values in mono (PLAN 10.2). */
function SpecTable({
  specs,
  name,
}: {
  specs: ProductDetailDTO["specs"];
  name: string;
}) {
  const groups = [...new Set(specs.map((spec) => spec.group))];
  return (
    <table className="w-full border-collapse border border-rule text-left text-sm">
      <caption className="sr-only">Thông số {name}</caption>
      {groups.map((group) => (
        <tbody key={group}>
          <tr className="border-y border-rule">
            <th
              scope="colgroup"
              colSpan={2}
              className="bg-paper-2 px-3 py-2 eyebrow text-ink-2"
            >
              {group}
            </th>
          </tr>
          {specs
            .filter((spec) => spec.group === group)
            .map((spec) => (
              <tr
                key={spec.label}
                className="border-b border-rule last:border-b-0"
              >
                <th
                  scope="row"
                  className="w-2/5 px-3 py-2.5 align-top font-normal text-ink-2"
                >
                  {spec.label}
                </th>
                <td className="px-3 py-2.5 align-top font-mono text-[13px] leading-5">
                  {spec.value}
                </td>
              </tr>
            ))}
        </tbody>
      ))}
    </table>
  );
}

/** Only for customers who have received the product (PLAN 6.9). */
async function ReviewBox({
  product,
}: {
  product: { id: number; name: string };
}) {
  const user = await getCurrentUser();
  if (!user) return null;
  const box = await getReviewBox(user.id, product.id, new Date());
  if (!box) return null;
  return (
    <div className="mb-8 border border-ink p-5">
      <OwnReview
        product={product}
        review={box.review}
        title="Đánh giá của bạn"
        empty="Bạn đã nhận sản phẩm này và chưa đánh giá."
      />
    </div>
  );
}

/** The form for signed-in customers, and their questions without an answer. */
async function AskBox({
  productId,
  slug,
}: {
  productId: number;
  slug: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    const next = encodeURIComponent(`${productHref(slug)}#hoi-dap`);
    return (
      <Link
        href={`/login?next=${next}`}
        className={buttonClasses({ variant: "secondary" })}
      >
        Đăng nhập để đặt câu hỏi
      </Link>
    );
  }
  const waiting = await listWaitingQuestions(user.id, productId);
  return (
    <div className="flex flex-col gap-8">
      <AskForm productId={productId} />
      {waiting.length > 0 ? (
        <section aria-labelledby="cau-hoi-cho" className="flex flex-col gap-2">
          <h3
            id="cau-hoi-cho"
            className="text-base leading-6 font-semibold tracking-normal"
          >
            Câu hỏi của bạn đang chờ trả lời
          </h3>
          <ul className="border-t border-rule">
            {waiting.map((item) => (
              <li
                key={item.id}
                className="border-b border-rule py-3 text-sm leading-6"
              >
                <p className="wrap-anywhere">{item.question}</p>
                <p className="font-mono text-xs leading-5 text-ink-2 tabular">
                  {formatDateVN(new Date(item.askedAt))}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Questions({ questions }: { questions: QuestionDTO[] }) {
  if (questions.length === 0) {
    return (
      <p className="text-base leading-7 text-ink-2">
        Chưa có câu hỏi nào được trả lời cho sản phẩm này.
      </p>
    );
  }
  return (
    <ul className="border-t border-rule">
      {questions.map((item) => (
        <li
          key={item.id}
          className="grid gap-x-12 gap-y-3 border-b border-rule py-5 lg:grid-cols-2"
        >
          <div className="flex flex-col gap-1">
            <h3 className="text-base leading-6 font-semibold tracking-normal wrap-anywhere">
              {item.question}
            </h3>
            <p className="text-xs leading-5 text-ink-2">
              {item.author},{" "}
              <span className="font-mono tabular">
                {formatDateVN(new Date(item.askedAt))}
              </span>
            </p>
          </div>
          <div className="flex flex-col gap-1 text-sm leading-6">
            <p className="max-w-prose whitespace-pre-line">{item.answer}</p>
            <p className="text-xs leading-5 text-ink-2">
              KeyHaus trả lời,{" "}
              <span className="font-mono tabular">
                {formatDateVN(new Date(item.answeredAt))}
              </span>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
