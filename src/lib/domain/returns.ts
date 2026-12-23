import type { OrderStatus, ReturnReason, ReturnStatus } from "./enums";
import { COMPLETE_AFTER_DAYS, COMPLETE_AFTER_MS } from "./order-status";

/** Return rules (PLAN 6.9). Pure functions. */

/** Returns end at the moment the order completes by itself (PLAN 6.5). */
export const RETURN_WINDOW_DAYS = COMPLETE_AFTER_DAYS;

/** `return_requests.note` is TEXT, capped by us. */
export const RETURN_NOTE_MAX = 1000;

/** First moment at which it is too late, epoch milliseconds. */
export const returnDeadline = (deliveredAt: number): number =>
  deliveredAt + COMPLETE_AFTER_MS;

/** Why an order takes no return request. */
export type ReturnRefusal =
  | "not_delivered"
  /** 7 days have passed since delivery. */
  | "expired"
  /** The shop closed the order before the 7 days were over. */
  | "closed";

/**
 * Only `delivered` orders, for 7 days. The clock decides, not only the
 * status: an order nobody opened since may still say `delivered`.
 */
export function returnRefusal(
  order: { status: OrderStatus; deliveredAt: number | null },
  now: number,
): ReturnRefusal | null {
  const { status, deliveredAt } = order;
  if (status !== "delivered" && status !== "completed") return "not_delivered";
  if (deliveredAt === null) return "not_delivered";
  if (now >= returnDeadline(deliveredAt)) return "expired";
  return status === "completed" ? "closed" : null;
}

export const RETURN_REFUSAL_MESSAGES: Record<ReturnRefusal, string> = {
  not_delivered: "Đơn chưa giao xong nên chưa đổi trả được.",
  expired: `Đã quá ${RETURN_WINDOW_DAYS} ngày kể từ khi nhận hàng nên đơn này không đổi trả được nữa.`,
  closed: "Đơn đã hoàn tất nên không đổi trả được nữa.",
};

/**
 * Units of a rejected request are free again: the customer still has them and
 * can ask once more, with a better description, until the 7 days are over.
 */
export const holdsUnits = (status: ReturnStatus): boolean =>
  status !== "rejected";

export type ReturnableLine = {
  orderItemId: number;
  /** Units bought and not in an earlier request. */
  remaining: number;
};

/** What is left to return per order line, in the order of the lines. */
export function returnableLines(
  bought: ReadonlyArray<{ id: number; quantity: number }>,
  requested: ReadonlyArray<{
    orderItemId: number;
    quantity: number;
    status: ReturnStatus;
  }>,
): ReturnableLine[] {
  return bought.map(({ id, quantity }) => {
    const taken = requested
      .filter((row) => row.orderItemId === id && holdsUnits(row.status))
      .reduce((sum, row) => sum + row.quantity, 0);
    return { orderItemId: id, remaining: Math.max(0, quantity - taken) };
  });
}

export type ReturnChoice = { orderItemId: number; quantity: number };

export type ReturnCheck =
  | { ok: true; lines: ReturnChoice[] }
  | { ok: false; problem: "nothing_chosen" }
  /** A line of another order, or no line at all. */
  | { ok: false; problem: "unknown_line" }
  | { ok: false; problem: "too_many"; orderItemId: number; remaining: number };

/**
 * Checks the units a customer wants to return. A line named twice counts as
 * the sum, so splitting a request over two entries gets nobody more units.
 */
export function checkReturn(
  available: ReadonlyArray<ReturnableLine>,
  wanted: ReadonlyArray<ReturnChoice>,
): ReturnCheck {
  const units = new Map<number, number>();
  for (const { orderItemId, quantity } of wanted) {
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`Expected a number of units, got ${quantity}`);
    }
    if (quantity === 0) continue;
    units.set(orderItemId, (units.get(orderItemId) ?? 0) + quantity);
  }
  if (units.size === 0) return { ok: false, problem: "nothing_chosen" };
  const lines = [...units].map(([orderItemId, quantity]) => ({
    orderItemId,
    quantity,
  }));
  for (const { orderItemId, quantity } of lines) {
    const line = available.find((row) => row.orderItemId === orderItemId);
    if (!line) return { ok: false, problem: "unknown_line" };
    if (quantity > line.remaining) {
      const { remaining } = line;
      return { ok: false, problem: "too_many", orderItemId, remaining };
    }
  }
  return { ok: true, lines };
}

export function tooManyMessage(
  item: { productName: string; variantName: string },
  remaining: number,
): string {
  const name = `${item.productName}, ${item.variantName}`;
  return remaining === 0
    ? `${name}: đã nằm hết trong yêu cầu trước.`
    : `${name}: chỉ còn trả được ${remaining} chiếc.`;
}

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  defective: "Hàng lỗi hoặc hỏng",
  wrong_item: "Giao sai sản phẩm",
  not_as_described: "Không đúng mô tả",
  changed_mind: "Không còn nhu cầu",
  other: "Lý do khác",
};

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  requested: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Bị từ chối",
  received: "Shop đã nhận hàng",
  refunded: "Đã hoàn tiền",
};

/**
 * What the shop does with a request (PLAN 6.9). Refusing is possible until
 * the goods are back; after that the shop owes the money.
 */
export const RETURN_TRANSITIONS: Record<
  ReturnStatus,
  ReadonlyArray<ReturnStatus>
> = {
  requested: ["approved", "rejected"],
  approved: ["received", "rejected"],
  received: ["refunded"],
  rejected: [],
  refunded: [],
};

export const canMoveReturn = (from: ReturnStatus, to: ReturnStatus): boolean =>
  RETURN_TRANSITIONS[from].includes(to);

/** Reasons for a refusal reach the customer, so they are never empty. */
export const REJECTION_MAX = 500;

/** Most the shop can still send back for an order: never more than it got. */
export const refundLimit = (
  order: { total: number },
  refundedBefore: number,
): number => Math.max(0, order.total - refundedBefore);

/**
 * What the customer paid for the returned goods: their share of the order
 * after coupon and points, without shipping.
 */
export function returnedValue(
  order: { subtotal: number; paidForGoods: number },
  lines: ReadonlyArray<{ unitPrice: number; quantity: number }>,
): number {
  if (order.subtotal <= 0) return 0;
  const goods = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  return Math.floor((goods * order.paidForGoods) / order.subtotal);
}

/**
 * The refund the form proposes: what the goods cost the customer, as far as
 * the order still has money to give back. 0 when an earlier request took all
 * of it, or a coupon had paid for the goods; only then may a request be
 * closed without a refund, otherwise it would stay open for ever.
 */
export const proposedRefund = (
  order: {
    subtotal: number;
    discountTotal: number;
    pointsDiscount: number;
    total: number;
  },
  lines: ReadonlyArray<{ unitPrice: number; quantity: number }>,
  refundedBefore: number,
): number =>
  Math.min(
    refundLimit(order, refundedBefore),
    returnedValue(
      {
        subtotal: order.subtotal,
        paidForGoods:
          order.subtotal - order.discountTotal - order.pointsDiscount,
      },
      lines,
    ),
  );
