import Image from "next/image";
import Link from "next/link";

import type { OrderSummaryDTO } from "@/lib/data/order-types";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";

import { OrderStatusBadge } from "./order-status-badge";

/** Orders as ruled rows; the whole row opens the order. */
export function OrderList({ orders }: { orders: OrderSummaryDTO[] }) {
  return (
    <ul className="border-t border-ink">
      {orders.map((order) => (
        <li
          key={order.code}
          className="relative flex gap-4 border-b border-rule py-4 hover:bg-paper-2"
        >
          <span className="relative block size-16 shrink-0 border border-rule bg-photo">
            {order.image ? (
              <Image
                src={order.image.url}
                alt=""
                fill
                sizes="64px"
                className="object-contain"
              />
            ) : null}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:justify-between sm:gap-6">
            <div className="flex min-w-0 flex-col gap-1 text-sm leading-5">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link
                  href={`/account/orders/${order.code}`}
                  className="font-mono font-semibold tabular underline-offset-4 after:absolute after:inset-0 hover:underline"
                >
                  {order.code}
                </Link>
                <time
                  dateTime={new Date(order.placedAt).toISOString()}
                  className="font-mono text-xs text-ink-2 tabular"
                >
                  {formatDateTimeVN(new Date(order.placedAt))}
                </time>
              </p>
              <p className="break-words">
                {order.firstItem}
                {order.otherItems > 0 ? (
                  <span className="text-ink-2">
                    {" "}
                    và {order.otherItems} sản phẩm khác
                  </span>
                ) : null}
              </p>
              {order.refundDue ? (
                <p className="text-warn-text">Chờ shop hoàn tiền</p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-start">
              <OrderStatusBadge status={order.status} />
              <p className="font-mono text-sm font-semibold tabular">
                {formatVnd(order.total)}
              </p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
