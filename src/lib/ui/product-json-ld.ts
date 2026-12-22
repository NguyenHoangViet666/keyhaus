import type { ProductDetailDTO } from "@/lib/data/catalog-types";
import { resolveVariantPrice } from "@/lib/domain/pricing";

/**
 * schema.org Product for search engines (PLAN Phase 4: price, stock,
 * rating). One offer per variant, each with its own link. A flash-sale price
 * carries `priceValidUntil`, because this markup is cached with the page.
 */
export function productJsonLd(
  product: ProductDetailDTO,
  siteUrl: string,
): Record<string, unknown> {
  const absolute = (path: string) => new URL(path, siteUrl).href;
  const pageUrl = absolute(`/p/${product.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription,
    image: product.images.map((image) => absolute(image.url)),
    brand: { "@type": "Brand", name: product.brand.name },
    category: product.category.name,
    url: pageUrl,
    offers: product.variants.map((variant) => {
      const price = resolveVariantPrice(variant, variant.offer, product.asOf);
      return {
        "@type": "Offer",
        name: variant.name,
        sku: variant.sku,
        url: `${pageUrl}?v=${encodeURIComponent(variant.sku)}`,
        price: price.unitPrice,
        priceCurrency: "VND",
        ...(price.flashSaleItemId !== null && variant.offer
          ? { priceValidUntil: new Date(variant.offer.endsAt).toISOString() }
          : {}),
        availability: variant.inStock
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        itemCondition: "https://schema.org/NewCondition",
      };
    }),
    // Google rejects an aggregateRating without any review.
    ...(product.ratingCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.ratingAvg,
            reviewCount: product.ratingCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };
}
