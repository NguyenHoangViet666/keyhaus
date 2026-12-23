import Link from "next/link";

import { productHref } from "@/components/shop/nav-data";
import type { ProductStatus } from "@/lib/domain/enums";

/** Product a review or question is about; linked while it has a page. */
export function AboutProduct({
  product,
  hash,
}: {
  product: { name: string; slug: string; status: ProductStatus };
  hash: string;
}) {
  return product.status === "active" ? (
    <Link
      href={`${productHref(product.slug)}#${hash}`}
      className="inline-block py-0.5 font-medium underline-offset-4 hover:underline"
    >
      {product.name}
    </Link>
  ) : (
    <span className="font-medium">{product.name}</span>
  );
}
