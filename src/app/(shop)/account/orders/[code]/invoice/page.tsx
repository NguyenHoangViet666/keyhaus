import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { OrderAmounts } from "@/components/orders/order-amounts";
import {
  AmountsSkeleton,
  OrderItemsSkeleton,
} from "@/components/orders/order-skeletons";
import { PrintButton } from "@/components/orders/print-button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { cn } from "@/lib/cn";
import { getOrder, settleBeforeReading } from "@/lib/data/orders";
import { addressLine } from "@/lib/domain/addresses";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/domain/order-status";
import { paymentStatusLabel } from "@/lib/domain/payments";
import { orderCodeSchema } from "@/lib/validation/orders";

export const metadata: Metadata = { title: "Hóa đơn" };

/** Column that only fits on a wide screen or on paper. */
const wideCell = "hidden sm:table-cell print:table-cell";

type Props = PageProps<"/account/orders/[code]/invoice">;

/** Invoice of one order: on paper only the sheet is left (PLAN 9, Phase 6). */
export default function InvoicePage({ params }: Props) {
  return (
    <Suspense fallback={<InvoiceSkeleton />}>
      <Invoice params={params} />
    </Suspense>
  );
}

async function Invoice({ params }: Pick<Props, "params">) {
  const parsed = orderCodeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  const code = parsed.data;
  const user = await requireUser(`/account/orders/${code}/invoice`);
  await settleBeforeReading(user.id, new Date());
  const order = await getOrder(user.id, code);
  if (!order) notFound();

  const facts = [
    { label: "Ngày đặt", value: formatDateTimeVN(new Date(order.placedAt)) },
    { label: "Tình trạng", value: ORDER_STATUS_LABELS[order.status] },
    {
      label: "Thanh toán",
      value: `${PAYMENT_METHOD_LABELS[order.paymentMethod]}. ${paymentStatusLabel(order)}.`,
    },
    ...(order.trackingCode
      ? [
          {
            label: "Mã vận đơn",
            value: [order.trackingCode, order.carrier]
              .filter(Boolean)
              .join(", "),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/account/orders/${order.code}`}
          className="inline-flex min-h-6 items-center gap-2 text-sm underline-offset-4 hover:underline pointer-coarse:min-h-10"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Về đơn hàng
        </Link>
        <PrintButton />
      </div>

      <article className="flex flex-col gap-8 border border-ink p-6 sm:p-10 print:border-0 print:p-0">
        <header className="flex flex-col gap-6 border-b border-ink pb-6">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-lg font-bold tracking-tight">KeyHaus</p>
            <p className="eyebrow text-ink-2">Hóa đơn bán hàng</p>
          </div>
          <h1 className="font-mono text-3xl leading-tight tracking-tight sm:text-5xl print:text-5xl">
            <span className="sr-only">Hóa đơn đơn hàng </span>
            {order.code}
          </h1>
        </header>

        <div className="grid gap-6 text-sm leading-6 sm:grid-cols-2 print:grid-cols-2">
          <section>
            <h2 className="mb-2 eyebrow text-ink-2">Người nhận</h2>
            <p className="font-semibold">{order.ship.name}</p>
            <p className="font-mono tabular">{order.ship.phone}</p>
            <p className="break-words">{addressLine(order.ship)}</p>
          </section>
          <dl className="flex flex-col gap-2">
            {facts.map((fact) => (
              <div key={fact.label} className="grid grid-cols-[6.5rem_1fr]">
                <dt className="text-ink-2">{fact.label}</dt>
                <dd className="break-words">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* On a phone the quantity and unit price move under the name. */}
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Hàng đã mua</caption>
          <thead className="border-y border-ink">
            <tr className="eyebrow text-ink-2">
              <th scope="col" className="py-2 pr-3 font-medium">
                Sản phẩm
              </th>
              <th
                scope="col"
                className={cn(wideCell, "px-3 py-2 text-right font-medium")}
              >
                SL
              </th>
              <th
                scope="col"
                className={cn(wideCell, "px-3 py-2 text-right font-medium")}
              >
                Đơn giá
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Thành tiền
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr
                key={item.id}
                className="break-inside-avoid border-b border-rule align-top"
              >
                <td className="py-3 pr-3 leading-5">
                  <p className="font-medium">{item.productName}</p>
                  <p className="text-ink-2">
                    {item.variantName}
                    {item.flashSale ? ", flash sale" : null}
                  </p>
                  <p className="font-mono text-xs text-ink-2">{item.sku}</p>
                  <p className="font-mono text-ink-2 tabular sm:hidden print:hidden">
                    {item.quantity} × {formatVnd(item.unitPrice)}
                  </p>
                </td>
                <td
                  className={cn(
                    wideCell,
                    "px-3 py-3 text-right font-mono tabular",
                  )}
                >
                  {item.quantity}
                </td>
                <td
                  className={cn(
                    wideCell,
                    "px-3 py-3 text-right font-mono whitespace-nowrap tabular",
                  )}
                >
                  {formatVnd(item.unitPrice)}
                </td>
                <td className="py-3 pl-3 text-right font-mono whitespace-nowrap tabular">
                  {formatVnd(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <OrderAmounts
          order={order}
          className="w-full break-inside-avoid sm:max-w-xs sm:self-end print:max-w-xs print:self-end"
        />
        <p className="border-t border-rule pt-4 text-xs leading-5 text-ink-2">
          Giá đã gồm mọi giảm giá ghi ở trên. Phiếu này không thay cho hóa đơn
          giá trị gia tăng.
        </p>
      </article>
    </>
  );
}

function InvoiceSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Đang tải hóa đơn</span>
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-10 w-28 pointer-coarse:h-11" />
      </div>
      <div className="flex flex-col gap-8 border border-ink p-6 sm:p-10">
        <div className="flex flex-col gap-6 border-b border-ink pb-6">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-10 w-96 max-w-full sm:h-14" />
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <OrderItemsSkeleton rows={2} />
        <AmountsSkeleton className="w-full sm:max-w-xs sm:self-end" />
      </div>
    </div>
  );
}
