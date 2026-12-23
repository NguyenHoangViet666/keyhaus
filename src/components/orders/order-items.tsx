import Image from "next/image";
import Link from "next/link";

import { productHref } from "@/components/shop/nav-data";
import { Badge } from "@/components/ui/badge";
import type { OrderItemDTO } from "@/lib/data/order-types";
import { formatVnd } from "@/lib/domain/money";

/** Goods of an order as they were sold: name, variant and price then. */
export function OrderItems({ items }: { items: OrderItemDTO[] }) {
  return (
    <ul className="border-t border-ink">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex gap-4 border-b border-rule py-4 text-sm leading-5"
        >
          <span className="relative block size-16 shrink-0 border border-rule bg-photo sm:size-20">
            {item.image ? (
              <Image
                src={item.image.url}
                alt=""
                fill
                sizes="80px"
                className="object-contain"
              />
            ) : null}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="font-semibold break-words">
                {item.slug ? (
                  <Link
                    href={productHref(item.slug, item.sku)}
                    className="underline-offset-4 hover:underline"
                  >
                    {item.productName}
                  </Link>
                ) : (
                  item.productName
                )}
              </p>
              <p className="text-ink-2">{item.variantName}</p>
              <p className="font-mono text-xs break-all text-ink-2">
                {item.sku}
              </p>
              {item.flashSale ? (
                <Badge tone="signal" className="mt-1 self-start">
                  Flash sale
                </Badge>
              ) : null}
            </div>
            <div className="flex shrink-0 items-baseline justify-between gap-4 font-mono tabular sm:flex-col sm:items-end sm:gap-1">
              <span className="text-ink-2">
                {item.quantity} × {formatVnd(item.unitPrice)}
              </span>
              <span className="font-semibold">{formatVnd(item.lineTotal)}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
