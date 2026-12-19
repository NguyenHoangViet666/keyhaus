/**
 * Storefront category menu. Mirrors the seeded categories (PLAN 11) so the
 * header works before the catalog data layer exists.
 * TODO(phase-4): read active categories from the cached catalog query
 * ('use cache' + cacheTag('catalog')) instead of this static list.
 */
export type NavCategory = {
  slug: string;
  name: string;
  children?: ReadonlyArray<{ slug: string; name: string }>;
};

export const SHOP_CATEGORIES: ReadonlyArray<NavCategory> = [
  {
    slug: "ban-phim",
    name: "Bàn phím",
    children: [
      { slug: "ban-phim-60-65", name: "60–65%" },
      { slug: "ban-phim-75", name: "75%" },
      { slug: "ban-phim-tkl", name: "TKL" },
      { slug: "ban-phim-full-size", name: "Full-size" },
    ],
  },
  { slug: "switch", name: "Switch" },
  { slug: "keycap", name: "Keycap" },
  { slug: "ke-tay", name: "Kê tay" },
  { slug: "lot-chuot", name: "Lót chuột" },
  { slug: "cap-phu-kien", name: "Cáp & phụ kiện" },
];

export const categoryHref = (slug: string) => `/c/${slug}`;

export const ACCOUNT_LINKS = [
  { href: "/account", label: "Tài khoản" },
  { href: "/account/orders", label: "Đơn hàng" },
  { href: "/account/wishlist", label: "Yêu thích" },
  { href: "/account/returns", label: "Đổi trả" },
  { href: "/account/points", label: "Điểm thưởng" },
] as const;
