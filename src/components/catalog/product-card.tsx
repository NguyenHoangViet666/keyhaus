import { FlightLink } from "@/components/motion/photo-flight";
import { productHref } from "@/components/shop/nav-data";
import { Rating } from "@/components/ui/rating";
import type { ProductCardDTO } from "@/lib/data/catalog-types";

import { CardPhoto } from "./card-photo";
import { ProductCardPrice } from "./card-price";
import { CompareToggle } from "./compare-toggle";
import { Highlight } from "./highlight";

/**
 * Product cell of a ruled grid. Square, no shadow: hovering draws the border
 * in ink and swaps to the second photo (PLAN 10.2). The name is the link and
 * covers the whole card, so the compare button can sit inside it.
 */
export function ProductCard({
  product,
  asOf,
  query,
  compare = false,
  eager = false,
  headingLevel: Heading = "h3",
}: {
  product: ProductCardDTO;
  asOf: number;
  /** Search words to mark in the name. */
  query?: string;
  /** Shows the "So sánh" toggle. */
  compare?: boolean;
  /** Load the photo right away (first row of a listing). */
  eager?: boolean;
  headingLevel?: "h2" | "h3";
}) {
  return (
    <article className="group relative flex h-full flex-col after:pointer-events-none after:absolute after:-inset-px after:border after:border-transparent after:transition-colors after:duration-150 hover:after:border-ink">
      <CardPhoto
        image={product.image}
        hoverImage={product.hoverImage}
        inStock={product.inStock}
        eager={eager}
      />
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <p className="eyebrow text-ink-2">{product.brandName}</p>
        <Heading className="text-sm leading-5 font-semibold tracking-normal sm:text-base sm:leading-6">
          <FlightLink
            productId={product.id}
            image={product.image}
            href={productHref(product.slug)}
            className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
          >
            <Highlight text={product.name} query={query} />
          </FlightLink>
        </Heading>
        {product.ratingCount > 0 ? (
          <Rating value={product.ratingAvg} count={product.ratingCount} />
        ) : (
          <p className="text-xs leading-4 text-ink-2">Chưa có đánh giá</p>
        )}
        <div className="mt-auto pt-1.5">
          <ProductCardPrice
            price={product.price}
            flash={product.flash}
            asOf={asOf}
          />
        </div>
        {compare ? (
          <CompareToggle
            productId={product.id}
            productName={product.name}
            className="relative z-10 -mb-1 -ml-3 self-start"
          />
        ) : null}
      </div>
    </article>
  );
}
