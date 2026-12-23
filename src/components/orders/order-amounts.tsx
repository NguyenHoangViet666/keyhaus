import { AmountRow, TotalRow } from "@/components/ui/amount-row";
import { cn } from "@/lib/cn";
import type { OrderDTO } from "@/lib/data/order-types";
import { formatVnd } from "@/lib/domain/money";
import { formatPoints } from "@/lib/domain/points";

/** What an order cost, line by line, as it was stored (PLAN 6.2). */
export function OrderAmounts({
  order,
  className,
}: {
  order: Pick<
    OrderDTO,
    | "subtotal"
    | "discountTotal"
    | "couponCode"
    | "pointsUsed"
    | "pointsDiscount"
    | "shippingFee"
    | "total"
  >;
  className?: string;
}) {
  return (
    <dl className={cn("flex flex-col gap-2 text-sm", className)}>
      <AmountRow label="Tạm tính">{formatVnd(order.subtotal)}</AmountRow>
      {order.couponCode ? (
        <AmountRow
          label={
            <>
              Mã <span className="font-mono break-all">{order.couponCode}</span>
            </>
          }
          plain={order.discountTotal === 0}
        >
          {order.discountTotal === 0
            ? "Miễn phí giao"
            : `-${formatVnd(order.discountTotal)}`}
        </AmountRow>
      ) : null}
      {order.pointsUsed > 0 ? (
        <AmountRow label={`Dùng ${formatPoints(order.pointsUsed)}`}>
          -{formatVnd(order.pointsDiscount)}
        </AmountRow>
      ) : null}
      <AmountRow label="Phí giao hàng" plain={order.shippingFee === 0}>
        {order.shippingFee === 0 ? "Miễn phí" : formatVnd(order.shippingFee)}
      </AmountRow>
      <TotalRow label="Tổng cộng">{formatVnd(order.total)}</TotalRow>
    </dl>
  );
}
