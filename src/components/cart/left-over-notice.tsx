"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { addLeftOverAction, dropLeftOverAction } from "@/lib/actions/cart";
import type { CartLineDTO } from "@/lib/data/cart-types";
import { MAX_CART_LINES } from "@/lib/domain/cart";

import { useCart } from "./cart-provider";

/** What was in the cart before signing in and the account had no room for. */
export function LeftOverNotice({ lines }: { lines: CartLineDTO[] }) {
  const { change } = useCart();
  return (
    <Alert
      className="mb-6"
      title={`${lines.length} sản phẩm chưa vào được giỏ`}
    >
      <p>
        Giỏ chứa tối đa {MAX_CART_LINES} sản phẩm khác nhau. Xóa bớt hoặc đặt
        đơn này trước, rồi thêm lại.
      </p>
      <ul className="mt-2 list-disc pl-5">
        {lines.map((line) => (
          <li key={line.variantId}>
            {line.quantity} × {line.productName}, {line.variantName}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => change(0, addLeftOverAction)}
        >
          Thêm vào giỏ
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => change(0, dropLeftOverAction)}
        >
          Bỏ các sản phẩm này
        </Button>
      </div>
    </Alert>
  );
}
