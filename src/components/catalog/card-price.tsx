"use client";

import { PriceTag, type PriceTagProps } from "@/components/ui/price-tag";
import type { CardFlashPrice, CardPrice } from "@/lib/domain/pricing";

import { useSalePhase } from "./use-sale-phase";

type Props = {
  price: CardPrice;
  flash: CardFlashPrice | null;
  asOf: number;
  size?: PriceTagProps["size"];
};

/** Price of a product card: the sale price while its flash sale runs. */
export function ProductCardPrice({ price, flash, asOf, size }: Props) {
  if (flash) {
    return <FlashPrice price={price} flash={flash} asOf={asOf} size={size} />;
  }
  return (
    <PriceTag
      price={price.price}
      compareAtPrice={price.compareAtPrice}
      from={price.from}
      size={size}
    />
  );
}

function FlashPrice({
  price,
  flash,
  asOf,
  size,
}: Props & { flash: CardFlashPrice }) {
  const phase = useSalePhase(flash.startsAt, flash.endsAt, asOf);
  const shown = phase === "running" ? flash : price;
  return (
    <PriceTag
      price={shown.price}
      compareAtPrice={shown.compareAtPrice}
      from={shown.from}
      size={size}
    />
  );
}
