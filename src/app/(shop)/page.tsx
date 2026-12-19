import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { categoryHref, SHOP_CATEGORIES } from "@/components/shop/nav-data";

// TODO(phase-4): hero banner, flash sale strip, best sellers, new arrivals,
// brands (PLAN 8.1). Until then the home page is the category index.
const CATEGORY_NOTES: Record<string, string> = {
  "ban-phim": "60% tới full-size, có dây và không dây, nhiều bản hot-swap.",
  switch: "Gói 35, 70, 90 con. Linear, tactile, clicky.",
  keycap: "PBT và ABS, chân MX, layout ANSI.",
  "ke-tay": "Gỗ, resin và da, đủ cỡ cho 60% tới full-size.",
  "lot-chuot": "Vải đế cao su, viền may, size S tới XL.",
  "cap-phu-kien": "Cáp xoắn USB-C, dụng cụ nhổ keycap, bộ lube.",
};

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 lg:px-6 lg:py-14">
      <p className="eyebrow text-ink-2">
        Danh mục · {SHOP_CATEGORIES.length} nhóm hàng
      </p>
      <h1 className="mt-3 max-w-3xl text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
        Bàn phím cơ và đồ setup cho bàn làm việc
      </h1>
      <p className="mt-4 max-w-xl text-base leading-7 text-ink-2">
        Chọn theo layout, loại switch và kết nối. Mỗi sản phẩm có bảng thông số
        đầy đủ để so trước khi mua.
      </p>

      <ul className="mt-10 grid grid-cols-1 border-t border-l border-rule sm:grid-cols-2 lg:grid-cols-3">
        {SHOP_CATEGORIES.map((category, index) => (
          <li key={category.slug} className="border-r border-b border-rule">
            <Link
              href={categoryHref(category.slug)}
              className="group flex h-full flex-col gap-3 p-5 transition-colors duration-150 hover:bg-paper-2 focus-visible:-outline-offset-2"
            >
              <span className="eyebrow text-ink-2">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="flex items-center justify-between gap-4 text-xl font-bold tracking-tight">
                {category.name}
                <ArrowRight
                  aria-hidden
                  className="size-5 shrink-0 text-ink-2 transition-colors duration-150 group-hover:text-ink"
                />
              </span>
              <span className="text-sm leading-6 text-ink-2">
                {CATEGORY_NOTES[category.slug]}
              </span>
              {category.children ? (
                <span className="mt-auto flex flex-wrap gap-1.5 pt-2">
                  {category.children.map((child) => (
                    <span
                      key={child.slug}
                      className="rounded-xs border border-rule-strong px-2 py-0.5 font-mono text-xs text-ink-2"
                    >
                      {child.name}
                    </span>
                  ))}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
