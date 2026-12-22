"use client";

import Link from "next/link";
import { useId, useRef, type ReactNode } from "react";

import { Alert } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import type { CartView } from "@/lib/data/cart-types";
import { formatVnd } from "@/lib/domain/money";
import { formatPoints } from "@/lib/domain/points";

import { CartLine } from "./cart-line";
import { useCart } from "./cart-provider";
import { CouponForm } from "./coupon-form";
import { BEST_SELLERS } from "./mini-cart";

/** `/cart` below its heading: lines on the left, totals on the right. */
export function CartPageView({ cart }: { cart: CartView }) {
  const listRef = useRef<HTMLElement>(null);

  return (
    <section
      ref={listRef}
      tabIndex={-1}
      aria-label="Sản phẩm trong giỏ"
      className="focus:outline-none"
    >
      {cart.lines.length === 0 ? (
        <EmptyState
          title="Giỏ hàng đang trống"
          description="Chưa biết chọn gì thì xem những mẫu khách mua nhiều nhất."
          action={
            <Link href={BEST_SELLERS} className={buttonClasses()}>
              Xem bàn phím bán chạy
            </Link>
          }
        />
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <div className="flex min-w-0 flex-col gap-4">
            {cart.blockedLines > 0 ? (
              <Alert tone="danger">
                {cart.blockedLines} sản phẩm cần xem lại, chưa tính vào tổng
                đơn. Đổi số lượng hoặc xoá để đặt hàng.
              </Alert>
            ) : null}
            <ul className="border-t border-ink">
              {cart.lines.map((line) => (
                <CartLine
                  key={line.variantId}
                  line={line}
                  size="md"
                  onFocusLost={() =>
                    listRef.current?.focus({ preventScroll: true })
                  }
                />
              ))}
            </ul>
          </div>
          <Summary cart={cart} />
        </div>
      )}
    </section>
  );
}

function Summary({ cart }: { cart: CartView }) {
  const { pending } = useCart();
  const headingId = useId();
  const noteId = useId();
  const freeShipping = cart.shippingFee === 0;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-5 border border-ink p-5 lg:sticky lg:top-36"
    >
      <h2 id={headingId} className="text-lg leading-6">
        Tóm tắt đơn
      </h2>
      <CouponForm coupon={cart.coupon} />
      <div
        aria-live="polite"
        aria-busy={pending !== null}
        className={cn("flex flex-col gap-4", pending && "opacity-50")}
      >
        <dl className="flex flex-col gap-2 border-t border-rule pt-4 text-sm">
          <Amount label="Tạm tính">{formatVnd(cart.subtotal)}</Amount>
          {cart.couponDiscount > 0 ? (
            <Amount label="Giảm giá">-{formatVnd(cart.couponDiscount)}</Amount>
          ) : null}
          <Amount label="Phí giao hàng" plain>
            {freeShipping ? "Miễn phí" : "Tính ở bước thanh toán"}
          </Amount>
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-rule pt-4">
            <dt className="font-semibold">Tổng</dt>
            <dd className="font-mono text-xl font-semibold tabular">
              {formatVnd(cart.total)}
            </dd>
          </div>
        </dl>
        <ul className="flex flex-col gap-1 text-sm leading-5 text-ink-2">
          {cart.toFreeShipping > 0 && cart.subtotal > 0 ? (
            <li>
              Mua thêm {formatVnd(cart.toFreeShipping)} để được miễn phí giao
              hàng.
            </li>
          ) : null}
          {cart.pointsEarned > 0 ? (
            <li>Tích {formatPoints(cart.pointsEarned)} khi đơn hoàn thành.</li>
          ) : null}
        </ul>
      </div>
      {/* TODO(phase-6): link to /checkout, off while blockedLines > 0. */}
      <div className="flex flex-col gap-2">
        <Button size="lg" fullWidth disabled aria-describedby={noteId}>
          Thanh toán
        </Button>
        <p id={noteId} className="text-sm leading-5 text-ink-2">
          Trang thanh toán chưa mở. Giỏ hàng được giữ lại cho bạn.
        </p>
      </div>
    </section>
  );
}

function Amount({
  label,
  plain = false,
  children,
}: {
  label: string;
  /** Words instead of a number. */
  plain?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-ink-2">{label}</dt>
      <dd className={cn("text-right", !plain && "font-mono tabular")}>
        {children}
      </dd>
    </div>
  );
}
