"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { applyCouponAction, removeCouponAction } from "@/lib/actions/cart";
import { cn } from "@/lib/cn";
import type { CartCouponDTO } from "@/lib/data/cart-types";

import { useCart } from "./cart-provider";

/** One coupon per order (PLAN 6.3): the field, or the code in use. */
export function CouponForm({ coupon }: { coupon: CartCouponDTO | null }) {
  const { change } = useCart();
  const [state, action] = useActionState(applyCouponAction, null);
  const failed = state?.ok === false ? state : null;

  if (coupon) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm leading-6">
            Mã{" "}
            <span className="font-mono font-semibold break-all">
              {coupon.code}
            </span>
          </p>
          <Button
            size="sm"
            variant="ghost"
            className="-mr-3"
            onClick={() => change(0, removeCouponAction)}
          >
            Bỏ mã
          </Button>
        </div>
        <p
          role="status"
          className={cn(
            "text-sm leading-5",
            coupon.applied
              ? "text-ok-text"
              : coupon.notNeeded
                ? "text-ink-2"
                : "text-danger-text",
          )}
        >
          {coupon.applied ? "Đã áp dụng" : coupon.message}
        </p>
      </div>
    );
  }

  return (
    <form action={action} noValidate>
      <Field
        label="Mã giảm giá"
        error={failed?.fieldErrors?.code ?? failed?.error}
      >
        <div className="flex gap-2">
          <Input
            // Put back what was typed: React empties the form after an action.
            key={failed?.values?.code}
            name="code"
            defaultValue={failed?.values?.code}
            maxLength={40}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="min-w-0 font-mono uppercase"
          />
          <SubmitButton variant="secondary">Áp dụng</SubmitButton>
        </div>
      </Field>
    </form>
  );
}
