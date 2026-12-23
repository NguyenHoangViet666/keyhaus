import type { UserRole } from "@/lib/domain/enums";

/** Admin menu (PLAN 7.5, 8.4). Hiding a link is not the lock: pages check. */

export type AdminNavItem = { href: string; label: string };
export type AdminNavGroup = {
  label: string;
  adminOnly: boolean;
  items: ReadonlyArray<AdminNavItem>;
};

const GROUPS: ReadonlyArray<AdminNavGroup> = [
  {
    label: "Vận hành",
    adminOnly: false,
    items: [
      { href: "/admin", label: "Tổng quan" },
      { href: "/admin/orders", label: "Đơn hàng" },
      { href: "/admin/returns", label: "Đổi trả" },
      { href: "/admin/inventory", label: "Kho" },
      { href: "/admin/reviews", label: "Đánh giá" },
      { href: "/admin/questions", label: "Hỏi đáp" },
    ],
  },
  {
    label: "Hàng hóa",
    adminOnly: true,
    items: [
      { href: "/admin/products", label: "Sản phẩm" },
      { href: "/admin/categories", label: "Danh mục" },
      { href: "/admin/brands", label: "Thương hiệu" },
    ],
  },
  {
    label: "Khuyến mãi",
    adminOnly: true,
    items: [
      { href: "/admin/coupons", label: "Coupon" },
      { href: "/admin/flash-sales", label: "Flash sale" },
      { href: "/admin/banners", label: "Banner" },
    ],
  },
  {
    label: "Hệ thống",
    adminOnly: true,
    items: [
      { href: "/admin/users", label: "Người dùng" },
      { href: "/admin/audit-log", label: "Nhật ký" },
    ],
  },
];

export const navGroupsFor = (role: UserRole): ReadonlyArray<AdminNavGroup> =>
  GROUPS.filter((group) => !group.adminOnly || role === "admin");

/** `/admin/orders/KH1` belongs to "Đơn hàng", `/admin` only to itself. */
export const isCurrentItem = (href: string, pathname: string): boolean =>
  pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
