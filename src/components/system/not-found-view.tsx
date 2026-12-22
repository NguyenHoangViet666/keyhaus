import Link from "next/link";

import { KeycapRow } from "@/components/shop/keycap-row";
import { categoryHref } from "@/components/shop/nav-data";
import { SearchForm } from "@/components/shop/search-form";
import { buttonClasses } from "@/components/ui/button";
import { getCategoryTree } from "@/lib/data/catalog";

export async function NotFoundView() {
  const categories = await getCategoryTree();
  return (
    <section className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 lg:grid-cols-[auto_1fr] lg:gap-16 lg:px-6 lg:py-20">
      <KeycapRow text="404" accentIndex={1} />
      <div className="flex max-w-xl flex-col gap-4">
        <p className="eyebrow text-ink-2">Lỗi 404 · Không tìm thấy</p>
        <h1 className="text-3xl leading-tight sm:text-4xl">
          Không có trang nào ở địa chỉ này
        </h1>
        <p className="text-base leading-7 text-ink-2">
          Đường dẫn có thể bị gõ sai, hoặc sản phẩm đã ngừng bán. Thử tìm lại
          theo tên, hoặc xem các danh mục bên dưới.
        </p>
        <SearchForm
          id="not-found-search"
          label="Tìm lại sản phẩm"
          className="max-w-md"
        />
        <ul className="flex flex-wrap gap-2 pt-2">
          {categories.map((category) => (
            <li key={category.slug}>
              <Link
                href={categoryHref(category.slug)}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
        <div className="pt-2">
          <Link href="/" className={buttonClasses({ variant: "primary" })}>
            Về trang chủ
          </Link>
        </div>
      </div>
    </section>
  );
}
