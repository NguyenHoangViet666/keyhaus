"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useMemo,
  useOptimistic,
  useState,
  type ReactNode,
} from "react";

import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/actions/types";
import type { CartView } from "@/lib/data/cart-types";

import { MiniCart } from "./mini-cart";

/** Changes sent to the server whose answer has not arrived yet. */
type Pending = { units: number };

type CartContextValue = {
  /** Read per request: `use(cart)` inside <Suspense>. */
  cart: Promise<CartView>;
  /** null when the cart on screen is what the server last answered. */
  pending: Pending | null;
  /**
   * Runs a cart action. `units` moves the header count at once; the real cart
   * replaces it when the answer arrives. Failures are shown as a toast.
   */
  change: (
    units: number,
    action: () => Promise<ActionResult>,
    onDone?: () => void,
  ) => void;
  /** Same, for callers already inside a form action. */
  send: (
    units: number,
    action: () => Promise<ActionResult>,
  ) => Promise<boolean>;
  /** Opens the mini cart; `added` names what was just put in. */
  openMiniCart: (added?: string) => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside <CartProvider>");
  return value;
}

/**
 * Shares one cart between the header, the mini cart and the buy buttons
 * (PLAN 6.10). The layout passes the promise without awaiting it, so the
 * page around it stays prerendered.
 */
export function CartProvider({
  cart,
  children,
}: {
  cart: Promise<CartView>;
  children: ReactNode;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, addPending] = useOptimistic<Pending | null, number>(
    null,
    (current, units) => ({ units: (current?.units ?? 0) + units }),
  );
  const [miniCart, setMiniCart] = useState<{ added: string | null } | null>(
    null,
  );

  const send = useCallback<CartContextValue["send"]>(
    async (units, action) => {
      addPending(units);
      let result: ActionResult;
      try {
        result = await action();
      } catch {
        // Offline or a server error: the cart on screen is still the old one.
        result = {
          ok: false,
          error: "Chưa cập nhật được giỏ hàng. Kiểm tra mạng rồi thử lại.",
        };
      }
      if (!result.ok) toast({ tone: "error", title: result.error });
      return result.ok;
    },
    [addPending, toast],
  );

  const change = useCallback<CartContextValue["change"]>(
    (units, action, onDone) =>
      startTransition(async () => {
        if (await send(units, action)) onDone?.();
      }),
    [send],
  );

  const openMiniCart = useCallback<CartContextValue["openMiniCart"]>(
    (added) => {
      setMiniCart({ added: added ?? null });
      // After adding, the cart just came back with the answer. Otherwise it
      // may be as old as the page: check prices and stock again.
      if (added === undefined) router.refresh();
    },
    [router],
  );
  const closeMiniCart = useCallback(() => setMiniCart(null), []);

  const value = useMemo(
    () => ({ cart, pending, change, send, openMiniCart }),
    [cart, pending, change, send, openMiniCart],
  );
  return (
    <CartContext.Provider value={value}>
      {children}
      <MiniCart
        open={miniCart !== null}
        added={miniCart?.added ?? null}
        onClose={closeMiniCart}
      />
    </CartContext.Provider>
  );
}
