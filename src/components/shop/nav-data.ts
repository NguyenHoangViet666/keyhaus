import type { CategoryNode } from "@/lib/data/catalog-types";

export type NavCategories = ReadonlyArray<CategoryNode>;

export const categoryHref = (slug: string) => `/c/${slug}`;
export const brandHref = (slug: string) => `/brands/${slug}`;

/** Product page, optionally on one variant (`?v=SKU`, PLAN 8.1). */
export const productHref = (slug: string, sku?: string) =>
  sku ? `/p/${slug}?v=${encodeURIComponent(sku)}` : `/p/${slug}`;

/** "Bàn phím 75%" under "Bàn phím" is just "75%" in a menu. */
export function shortCategoryName(name: string, parentName: string): string {
  const prefix = `${parentName} `;
  return name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

/** Where an empty cart or an account without orders points to. */
export const BEST_SELLERS = "/c/ban-phim?sort=best_selling";

export const ACCOUNT_LINKS = [
  { href: "/account", label: "Tài khoản" },
  { href: "/account/orders", label: "Đơn hàng" },
  { href: "/account/wishlist", label: "Yêu thích" },
  { href: "/account/returns", label: "Đổi trả" },
  { href: "/account/points", label: "Điểm thưởng" },
] as const;
