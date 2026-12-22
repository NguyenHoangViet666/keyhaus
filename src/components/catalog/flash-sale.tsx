"use client";

import Image from "next/image";
import Link from "next/link";

import { productHref } from "@/components/shop/nav-data";
import { Badge } from "@/components/ui/badge";
import { PriceTag } from "@/components/ui/price-tag";
import { cn } from "@/lib/cn";
import type { FlashSaleDTO, FlashSaleItemDTO } from "@/lib/data/catalog-types";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { flashUnitsLeft, type SalePhase } from "@/lib/domain/pricing";

import { Countdown } from "./countdown";
import { SectionHeading } from "./section-heading";
import { useSalePhase } from "./use-sale-phase";

/** Units left at the sale price, as a number and a bar. */
function QuotaBar({ quota, sold }: { quota: number; sold: number }) {
  const left = flashUnitsLeft({ quota, sold });
  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden className="h-1.5 border border-ink">
        <div
          className="h-full bg-signal"
          style={{ width: `${quota > 0 ? (left / quota) * 100 : 0}%` }}
        />
      </div>
      <p className="font-mono text-xs text-ink-2 tabular">
        {left > 0 ? `Còn ${left}/${quota} suất giá sale` : "Đã hết suất sale"}
      </p>
    </div>
  );
}

function FlashSaleItem({
  item,
  phase,
}: {
  item: FlashSaleItemDTO;
  phase: SalePhase;
}) {
  const soldOut = flashUnitsLeft(item) === 0;
  return (
    <article className="group relative flex h-full flex-col after:pointer-events-none after:absolute after:-inset-px after:border after:border-transparent after:transition-colors after:duration-150 hover:after:border-ink">
      <div className="relative aspect-[4/3] border-b border-rule bg-photo">
        {item.image ? (
          <Image
            src={item.image.url}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-contain"
          />
        ) : null}
        {item.inStock ? null : (
          <Badge tone="solid" className="absolute top-2 left-2">
            Hết hàng
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <h3 className="text-sm leading-5 font-semibold tracking-normal sm:text-base sm:leading-6">
          <Link
            href={productHref(item.slug, item.sku)}
            className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
          >
            {item.name}
          </Link>
        </h3>
        <p className="font-mono text-xs leading-5 text-ink-2">
          {item.variantName}
        </p>
        <div className="mt-auto flex flex-col gap-2 pt-1.5">
          {phase === "running" && soldOut ? (
            <PriceTag price={item.price} />
          ) : (
            <PriceTag price={item.salePrice} compareAtPrice={item.price} />
          )}
          {phase === "running" ? (
            <QuotaBar quota={item.quota} sold={item.sold} />
          ) : (
            <p className="font-mono text-xs text-ink-2 tabular">
              {item.quota} suất giá sale
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function SaleGrid({
  items,
  phase,
  label,
  className,
}: {
  items: ReadonlyArray<FlashSaleItemDTO>;
  phase: SalePhase;
  label: string;
  className?: string;
}) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "grid grid-cols-2 border-t border-l border-rule lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item) => (
        <li key={item.id} className="min-w-0 border-r border-b border-rule">
          <FlashSaleItem item={item} phase={phase} />
        </li>
      ))}
    </ul>
  );
}

function PhaseBadge({ phase }: { phase: SalePhase }) {
  if (phase === "running") return <Badge tone="signal">Đang diễn ra</Badge>;
  if (phase === "upcoming") return <Badge>Sắp diễn ra</Badge>;
  return <Badge>Đã kết thúc</Badge>;
}

/** One sale on /flash-sale. Goes from upcoming to running to ended by itself. */
export function FlashSaleSection({
  sale,
  asOf,
}: {
  sale: FlashSaleDTO;
  asOf: number;
}) {
  const phase = useSalePhase(sale.startsAt, sale.endsAt, asOf);
  const headingId = `flash-sale-${sale.id}`;
  return (
    <section aria-labelledby={headingId}>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id={headingId} className="text-2xl leading-8">
          {sale.name}
        </h2>
        <PhaseBadge phase={phase} />
        <p className="w-full font-mono text-xs text-ink-2 tabular sm:w-auto">
          {formatDateTimeVN(new Date(sale.startsAt))} đến{" "}
          {formatDateTimeVN(new Date(sale.endsAt))}
        </p>
        {phase === "ended" ? null : (
          <Countdown
            to={phase === "running" ? sale.endsAt : sale.startsAt}
            label={phase === "running" ? "Kết thúc" : "Bắt đầu"}
            className="sm:ml-auto"
          />
        )}
      </div>
      {phase === "ended" ? (
        <p className="border border-dashed border-rule-strong px-5 py-6 text-sm leading-6 text-ink-2">
          Đợt sale này đã kết thúc, sản phẩm bán lại theo giá thường.
        </p>
      ) : (
        <SaleGrid
          items={sale.items}
          phase={phase}
          label={sale.name}
          className="sm:grid-cols-3"
        />
      )}
    </section>
  );
}

/** One row on a wide screen, two on a phone. */
const HOME_ITEMS = 4;

/** Home page strip: the running sale, or the next one (PLAN 8.1). */
export function FlashSaleStrip({
  sales,
  asOf,
  className,
}: {
  sales: ReadonlyArray<FlashSaleDTO>;
  asOf: number;
  className?: string;
}) {
  const [sale, ...rest] = sales;
  if (!sale) return null;
  return (
    <StripSale
      key={sale.id}
      sale={sale}
      rest={rest}
      asOf={asOf}
      className={className}
    />
  );
}

function StripSale({
  sale,
  rest,
  asOf,
  className,
}: {
  sale: FlashSaleDTO;
  rest: ReadonlyArray<FlashSaleDTO>;
  asOf: number;
  className?: string;
}) {
  const phase = useSalePhase(sale.startsAt, sale.endsAt, asOf);
  if (phase === "ended") {
    // The cached page may be older than the sale: move on to the next one.
    return <FlashSaleStrip sales={rest} asOf={asOf} className={className} />;
  }
  return (
    <section aria-labelledby="home-flash-sale" className={className}>
      <SectionHeading
        id="home-flash-sale"
        title={
          <>
            <span
              aria-hidden
              className="mr-2.5 inline-block size-3.5 rounded-xs bg-signal"
            />
            Flash sale
          </>
        }
        aside={
          <Countdown
            to={phase === "running" ? sale.endsAt : sale.startsAt}
            label={phase === "running" ? "Kết thúc" : "Bắt đầu"}
          />
        }
        href="/flash-sale"
        linkLabel="Xem trang flash sale"
      />
      <SaleGrid
        items={sale.items.slice(0, HOME_ITEMS)}
        phase={phase}
        label={sale.name}
      />
    </section>
  );
}
