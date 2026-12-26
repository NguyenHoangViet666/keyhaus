"use client";

import { Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useOptimistic } from "react";

import { motionAllowed } from "@/components/motion/motion";
import { RollingText } from "@/components/motion/rolling-text";
import { productHref } from "@/components/shop/nav-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantity-input";
import {
  acceptCartPriceAction,
  removeFromCartAction,
  setCartQuantityAction,
} from "@/lib/actions/cart";
import { cn } from "@/lib/cn";
import type { CartLineDTO, CartPriceDTO } from "@/lib/data/cart-types";
import { formatVnd } from "@/lib/domain/money";

import { useCart } from "./cart-provider";

/** One product in the cart, in the mini cart or on the cart page. */
export function CartLine({
  line,
  size = "sm",
  arriving = false,
  onFocusLost,
}: {
  line: CartLineDTO;
  size?: "sm" | "md";
  /** Just added: it opens up in the list. */
  arriving?: boolean;
  /** The pressed button is about to disappear: the list takes the focus. */
  onFocusLost: () => void;
}) {
  const { change } = useCart();
  const { variantId, problem } = line;
  const [quantity, setShown] = useOptimistic(line.quantity);
  const [removing, setRemoving] = useOptimistic(false);
  // Under "Giỏ hàng": the h1 of the page, or the h2 of the mini cart.
  const Name = size === "md" ? "h2" : "h3";
  const name = `${line.productName}, ${line.variantName}`;

  const setQuantity = (next: number, onDone?: () => void) =>
    change(
      next - quantity,
      () => {
        setShown(next);
        return setCartQuantityAction({ variantId, quantity: next });
      },
      onDone,
    );
  const remove = () =>
    change(
      -quantity,
      () => {
        setRemoving(true);
        return afterClosing(removeFromCartAction({ variantId }));
      },
      onFocusLost,
    );
  const acceptPrice = () =>
    change(0, () => acceptCartPriceAction({ variantId }), onFocusLost);

  return (
    // One grid row, so a line that goes closes up instead of vanishing.
    <li
      className={cn(
        "grid border-b border-rule transition-[grid-template-rows,opacity] duration-240",
        removing ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
        arriving && "line-in",
      )}
    >
      <div className={cn("min-h-0", removing && "overflow-clip")}>
        <div
          className={cn("flex gap-4 py-4", size === "md" && "sm:gap-6 sm:py-6")}
        >
          <span
            className={cn(
              "relative block size-20 shrink-0 border border-rule bg-photo",
              size === "md" && "sm:size-28",
            )}
          >
            {line.image ? (
              <Image
                src={line.image.url}
                alt=""
                fill
                sizes={
                  size === "md" ? "(min-width: 640px) 112px, 80px" : "80px"
                }
                className="object-contain"
              />
            ) : null}
          </span>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Name
                  className={cn(
                    "text-sm leading-5 font-semibold",
                    size === "md" && "sm:text-base sm:leading-6",
                  )}
                >
                  {line.slug ? (
                    <Link
                      href={productHref(line.slug, line.sku)}
                      className="underline-offset-4 hover:underline"
                    >
                      {line.productName}
                    </Link>
                  ) : (
                    line.productName
                  )}
                </Name>
                <p className="text-sm leading-5 text-ink-2">
                  {line.variantName}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="-mt-2 -mr-2"
                onClick={remove}
                disabled={removing}
                aria-label={`Xóa ${name}`}
                title="Xóa"
              >
                <Trash2 aria-hidden />
              </Button>
            </div>

            {problem ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="danger">{problem.message}</Badge>
                {problem.code === "not_enough" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setQuantity(line.maxQuantity, onFocusLost)}
                  >
                    Đổi thành {line.maxQuantity}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {line.priceChange ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-l-4 border-warn pl-3 text-sm leading-5">
                <p>{line.priceChange}</p>
                <Button size="sm" variant="secondary" onClick={acceptPrice}>
                  Đồng ý giá mới
                </Button>
              </div>
            ) : null}

            <div className="mt-auto flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <QuantityInput
                size={size === "md" ? "md" : "sm"}
                value={quantity}
                onChange={(next) => setQuantity(next)}
                // Above the stock the stepper still shows the real number, so the
                // customer can step down from it.
                max={Math.max(line.maxQuantity, quantity)}
                disabled={removing || line.maxQuantity === 0}
                label={`Số lượng ${name}`}
              />
              <div className="ml-auto flex flex-col items-end gap-0.5 font-mono tabular">
                {line.prices.length > 1 || line.prices[0]?.flashSale
                  ? line.prices.map((price) => (
                      <PricePart key={price.unitPrice} price={price} />
                    ))
                  : null}
                <p className="text-sm leading-6 font-semibold">
                  {line.lineTotal === null ? (
                    <span className="font-sans text-xs font-normal text-ink-2">
                      Chưa tính vào đơn
                    </span>
                  ) : (
                    <RollingText>{formatVnd(line.lineTotal)}</RollingText>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

/** The answer, but not before the line has closed up (`duration-240`). */
async function afterClosing<T>(answer: Promise<T>): Promise<T> {
  const wait = motionAllowed() ? 240 : 0;
  const [result] = await Promise.all([
    answer,
    new Promise((resolve) => window.setTimeout(resolve, wait)),
  ]);
  return result;
}

/** "Flash sale 2 × 220.000₫" */
function PricePart({ price }: { price: CartPriceDTO }) {
  return (
    <p className="text-xs leading-5 text-ink-2">
      {price.flashSale ? (
        <span className="font-sans font-semibold text-signal-text">
          Flash sale{" "}
        </span>
      ) : null}
      {price.quantity} × {formatVnd(price.unitPrice)}
    </p>
  );
}
