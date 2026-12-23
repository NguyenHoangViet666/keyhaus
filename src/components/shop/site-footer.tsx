import Link from "next/link";

import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { getCategoryTree } from "@/lib/data/catalog";

import { Logo } from "./logo";
import { ACCOUNT_LINKS, categoryHref } from "./nav-data";

// Facts from the shop rules (PLAN 6.6, 6.9, 6.11), not marketing lines.
const BUYING_FACTS = [
  "Thanh toán khi nhận hàng (COD) hoặc qua VNPay.",
  "Phí giao từ 20.000₫ cho gói đến 1kg, miễn phí cho đơn từ 1.000.000₫.",
  "Đổi trả trong 7 ngày kể từ khi nhận hàng.",
  "Tích 1 điểm cho mỗi 10.000₫ khi đơn giao thành công, 1 điểm = 100₫.",
] as const;

export async function SiteFooter() {
  const categories = await getCategoryTree();
  return (
    <footer className="mt-auto border-t border-ink bg-paper print:hidden">
      <div className="mx-auto grid max-w-7xl gap-x-8 gap-y-10 px-4 py-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.6fr] lg:px-6">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="max-w-xs text-sm leading-6 text-ink-2">
            Bàn phím cơ, switch, keycap, kê tay, lót chuột và cáp cho bàn làm
            việc.
          </p>
        </div>

        <nav aria-label="Danh mục (chân trang)">
          <h2 className="mb-3 eyebrow text-ink-2">Cửa hàng</h2>
          <ul className="flex flex-col text-sm">
            {categories.map((category) => (
              <li key={category.slug}>
                <Link
                  href={categoryHref(category.slug)}
                  className="inline-flex min-h-7 items-center text-ink underline-offset-4 hover:underline pointer-coarse:min-h-10"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Tài khoản (chân trang)">
          <h2 className="mb-3 eyebrow text-ink-2">Tài khoản</h2>
          <ul className="flex flex-col text-sm">
            {ACCOUNT_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-7 items-center text-ink underline-offset-4 hover:underline pointer-coarse:min-h-10"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="footer-buying">
          <h2 id="footer-buying" className="mb-3 eyebrow text-ink-2">
            Mua hàng
          </h2>
          <ul className="flex flex-col border-t border-rule text-sm">
            {BUYING_FACTS.map((fact) => (
              <li key={fact} className="border-b border-rule py-2 leading-6">
                {fact}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="border-t border-rule">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
          <p className="eyebrow text-ink-2">
            KeyHaus · Bàn phím cơ &amp; đồ setup
          </p>
          <ThemeSwitcher />
        </div>
      </div>
    </footer>
  );
}
