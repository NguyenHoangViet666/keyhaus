/**
 * Shapes the storefront receives from the data layer. Plain JSON values (times
 * are epoch milliseconds) so they can be cached, sent to client components and
 * returned by route handlers. No server imports here.
 */
import type { ProductAttributeKey } from "@/lib/domain/enums";
import type { CompareGroup } from "@/lib/domain/compare";
import type {
  CardFlashPrice,
  CardPrice,
  FlashOffer,
} from "@/lib/domain/pricing";
import type { StockInfo } from "@/lib/domain/stock";

export type ImageDTO = {
  url: string;
  alt: string;
  width: number;
  height: number;
};

export type ProductCardDTO = {
  id: number;
  slug: string;
  name: string;
  brandName: string;
  image: ImageDTO | null;
  hoverImage: ImageDTO | null;
  price: CardPrice;
  /** Price during the current or next flash sale, when it is lower. */
  flash: CardFlashPrice | null;
  ratingAvg: number;
  ratingCount: number;
  inStock: boolean;
};

/** `asOf`: when the data was read; clocks compare flash sales against it. */
export type CardList = { items: ProductCardDTO[]; asOf: number };

export type CategoryNode = {
  id: number;
  name: string;
  slug: string;
  children: Array<{ id: number; name: string; slug: string }>;
};

export type CategoryDTO = {
  id: number;
  name: string;
  slug: string;
  description: string;
  parent: { name: string; slug: string } | null;
  children: Array<{ name: string; slug: string; productCount: number }>;
  /** The category itself plus its children. */
  scopeIds: number[];
};

export type BrandDTO = {
  id: number;
  name: string;
  slug: string;
  description: string;
  logoUrl: string | null;
  productCount: number;
};

export type FacetValue = { value: string; label: string; count: number };

export type Facets = {
  brands: FacetValue[];
  attributes: Array<{ key: ProductAttributeKey; values: FacetValue[] }>;
  inStockCount: number;
  /** Cheapest and dearest product before the price filter. */
  priceBounds: { min: number; max: number } | null;
};

/**
 * How the search words were matched: every word, only some of them, or a
 * plain substring (PLAN 6.12 fallback). null when nothing was searched.
 */
export type SearchMatch = "all" | "some" | "substring" | null;

export type ProductListDTO = CardList & {
  total: number;
  page: number;
  totalPages: number;
  facets: Facets;
  match: SearchMatch;
};

export type VariantDTO = {
  id: number;
  sku: string;
  name: string;
  options: Record<string, string>;
  price: number;
  compareAtPrice: number | null;
  stock: StockInfo;
  inStock: boolean;
  /** Position in the product's image list. */
  imageIndex: number | null;
  offer: FlashOffer | null;
};

export type ProductDetailDTO = {
  id: number;
  slug: string;
  name: string;
  brand: { name: string; slug: string };
  category: {
    id: number;
    name: string;
    slug: string;
    /** Hidden categories have no page to link to. */
    hasPage: boolean;
    parent: { name: string; slug: string } | null;
  };
  /** Set by the shop for search engines; null = name and short description. */
  seoTitle: string | null;
  seoDescription: string | null;
  shortDescription: string;
  description: string;
  specs: Array<{ group: string; label: string; value: string }>;
  images: ImageDTO[];
  variants: VariantDTO[];
  ratingAvg: number;
  ratingCount: number;
  soldCount: number;
  asOf: number;
};

export type ReviewDTO = {
  id: number;
  rating: number;
  title: string;
  body: string;
  author: string;
  createdAt: number;
  adminReply: string | null;
};

export type ReviewPageDTO = {
  items: ReviewDTO[];
  /** Reviews matching the star filter. */
  total: number;
  page: number;
  totalPages: number;
  /** Published reviews per star, index 0 = 1 star. */
  perStar: [number, number, number, number, number];
};

export type QuestionDTO = {
  id: number;
  question: string;
  author: string;
  askedAt: number;
  answer: string;
  answeredAt: number;
};

export type BannerDTO = {
  id: number;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
};

export type FlashSaleItemDTO = {
  id: number;
  productId: number;
  slug: string;
  sku: string;
  name: string;
  variantName: string;
  image: ImageDTO | null;
  /** Another photo of the product, shown on hover. */
  hoverImage: ImageDTO | null;
  price: number;
  salePrice: number;
  quota: number;
  sold: number;
  inStock: boolean;
};

export type FlashSaleDTO = {
  id: number;
  name: string;
  startsAt: number;
  endsAt: number;
  items: FlashSaleItemDTO[];
};

export type FlashSalesDTO = { sales: FlashSaleDTO[]; asOf: number };

export type HomeDTO = {
  hero: BannerDTO[];
  strip: BannerDTO | null;
  categories: Array<{
    name: string;
    slug: string;
    productCount: number;
    image: ImageDTO | null;
    children: Array<{ name: string; slug: string }>;
  }>;
  bestSellers: ProductCardDTO[];
  newArrivals: ProductCardDTO[];
  brands: BrandDTO[];
  asOf: number;
};

export type SuggestionsDTO = {
  products: Array<
    Pick<ProductCardDTO, "id" | "slug" | "name" | "image" | "price" | "flash">
  >;
  categories: Array<{ name: string; slug: string }>;
  asOf: number;
};

export type CompareProductDTO = ProductCardDTO & {
  brandSlug: string;
  categoryName: string;
};

export type CompareDTO = {
  products: CompareProductDTO[];
  groups: CompareGroup[];
  asOf: number;
};

export type SitemapDTO = {
  categories: Array<{ slug: string; updatedAt: number }>;
  brands: Array<{ slug: string; updatedAt: number }>;
  products: Array<{ slug: string; updatedAt: number }>;
};
