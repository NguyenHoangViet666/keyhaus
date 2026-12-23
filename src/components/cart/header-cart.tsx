"use client";

import { ShoppingBag } from "lucide-react";
import { Suspense, use, type MouseEvent } from "react";

import { HeaderIconLink } from "@/components/shop/header-icon-link";

import { useCart } from "./cart-provider";

/**
 * Cart icon with the number of units (PLAN 6.10). A link to `/cart` that
 * opens the mini cart instead once the page is interactive. The count is read
 * per request, so it waits behind <Suspense>.
 */
export function HeaderCart() {
  return (
    <Suspense fallback={<CartLink />}>
      <WithCount />
    </Suspense>
  );
}

function WithCount() {
  const { cart, pending } = useCart();
  return <CartLink count={use(cart).units + (pending?.units ?? 0)} />;
}

function CartLink({ count }: { count?: number }) {
  const { openMiniCart } = useCart();

  const onClick = (event: MouseEvent) => {
    // New tab, new window, or already on the full page: behave as a link.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    // Read on click: during prerendering the path is not known everywhere.
    if (window.location.pathname === "/cart") return;
    event.preventDefault();
    openMiniCart();
  };

  return (
    <HeaderIconLink
      href="/cart"
      label="Giỏ hàng"
      count={count}
      onClick={onClick}
      className="-mr-2 lg:mr-0"
    >
      <ShoppingBag aria-hidden />
    </HeaderIconLink>
  );
}
