"use client";

import { useEffect, useMemo, useState } from "react";

import type { CardList } from "@/lib/data/catalog-types";
import {
  pushRecent,
  RECENTLY_VIEWED_KEY,
  RECENTLY_VIEWED_MAX,
} from "@/lib/ui/stored-list";

import { ProductCard } from "./product-card";
import { SectionHeading } from "./section-heading";
import { readStoredIds, useStoredIds, writeStoredIds } from "./use-stored-list";

/** Remembers that this product page was opened. */
export function RecordView({ productId }: { productId: number }) {
  useEffect(() => {
    writeStoredIds(
      RECENTLY_VIEWED_KEY,
      pushRecent(
        readStoredIds(RECENTLY_VIEWED_KEY, RECENTLY_VIEWED_MAX),
        productId,
      ),
    );
  }, [productId]);
  return null;
}

/**
 * "Vừa xem" row (PLAN Phase 4). Ids live in this browser; names and prices
 * are fetched so they are never out of date. Renders nothing until there is
 * something to show: it sits at the end of the page, so nothing jumps.
 */
export function RecentlyViewed({
  excludeId,
  className,
}: {
  /** The product being looked at. */
  excludeId?: number;
  className?: string;
}) {
  const stored = useStoredIds(RECENTLY_VIEWED_KEY, RECENTLY_VIEWED_MAX);
  const key = useMemo(
    () => stored.filter((id) => id !== excludeId).join(","),
    [stored, excludeId],
  );
  const [list, setList] = useState<CardList | null>(null);

  useEffect(() => {
    if (key === "") return;
    const controller = new AbortController();
    fetch(`/api/products?ids=${key}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: CardList | null) => {
        if (data) setList(data);
      })
      .catch(() => {
        // Offline or aborted: the row simply does not appear.
      });
    return () => controller.abort();
  }, [key]);

  if (key === "" || !list || list.items.length === 0) return null;
  return (
    <section aria-labelledby="recently-viewed" className={className}>
      <SectionHeading id="recently-viewed" title="Vừa xem" />
      {/* One row that scrolls sideways: up to 12 products, no extra height. */}
      <ul className="relative flex snap-x overflow-x-auto">
        {list.items.map((product) => (
          <li
            key={product.id}
            className="w-44 shrink-0 snap-start border-y border-r border-rule first:border-l sm:w-56"
          >
            <ProductCard product={product} asOf={list.asOf} />
          </li>
        ))}
      </ul>
    </section>
  );
}
