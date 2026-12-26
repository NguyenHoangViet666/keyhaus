"use client";

import Link from "next/link";
import { Suspense, use, useRef } from "react";

import { RollingText } from "@/components/motion/rolling-text";
import { BEST_SELLERS } from "@/components/shop/nav-data";
import { buttonClasses } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { formatVnd } from "@/lib/domain/money";

import { CartLine } from "./cart-line";
import { useCart, type AddedToCart } from "./cart-provider";

/** Drawer with the cart, opened from the header and after "Thêm vào giỏ". */
export function MiniCart({
  open,
  added,
  onClose,
}: {
  open: boolean;
  added: AddedToCart | null;
  onClose: () => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Giỏ hàng"
      footer={
        <Suspense fallback={null}>
          <MiniCartFooter onClose={onClose} />
        </Suspense>
      }
    >
      {/* Always present, so the text that arrives is announced. */}
      <p
        role="status"
        className={cn(
          added &&
            "border-b border-ok px-5 py-3 text-sm leading-6 text-ok-text",
        )}
      >
        {added ? `Đã thêm ${added.label}` : null}
      </p>
      <Suspense
        fallback={
          <div aria-busy="true" className="flex flex-col gap-4 p-5">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        }
      >
        <MiniCartLines added={added} onClose={onClose} />
      </Suspense>
    </Drawer>
  );
}

function MiniCartLines({
  added,
  onClose,
}: {
  added: AddedToCart | null;
  onClose: () => void;
}) {
  const { cart } = useCart();
  const { lines } = use(cart);
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      aria-label="Sản phẩm trong giỏ"
      role="group"
      className="px-5 focus:outline-none"
    >
      {lines.length === 0 ? (
        <div className="flex flex-col items-start gap-4 py-8">
          <p className="text-sm leading-6 text-ink-2">Giỏ hàng đang trống.</p>
          <Link
            href={BEST_SELLERS}
            onClick={onClose}
            className={buttonClasses()}
          >
            Xem bàn phím bán chạy
          </Link>
        </div>
      ) : (
        <ul>
          {lines.map((line) => (
            <CartLine
              key={line.variantId}
              line={line}
              arriving={line.variantId === added?.variantId}
              onFocusLost={() => ref.current?.focus({ preventScroll: true })}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function MiniCartFooter({ onClose }: { onClose: () => void }) {
  const { cart, pending } = useCart();
  const { lines, subtotal, blockedLines } = use(cart);
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {blockedLines > 0 ? (
        <p className="text-sm leading-5 text-danger-text">
          {blockedLines} sản phẩm cần xem lại, chưa tính vào tạm tính.
        </p>
      ) : null}
      <p
        aria-live="polite"
        aria-busy={pending !== null}
        className="flex items-baseline justify-between gap-4 text-sm"
      >
        <span>Tạm tính</span>
        <span
          className={cn(
            "font-mono text-base font-semibold tabular",
            pending && "opacity-50",
          )}
        >
          <RollingText>{formatVnd(subtotal)}</RollingText>
        </span>
      </p>
      <Link
        href="/cart"
        onClick={onClose}
        className={buttonClasses({ fullWidth: true })}
      >
        Xem giỏ hàng
      </Link>
    </div>
  );
}
