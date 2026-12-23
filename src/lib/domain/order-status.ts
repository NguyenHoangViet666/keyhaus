import {
  ORDER_STATUSES,
  type OrderStatus,
  type PaymentMethod,
  type UserRole,
} from "./enums";

/**
 * Life of an order (PLAN 6.5). Pure functions: every status change in the app
 * asks `canTransition` first, whoever makes it.
 */

/** Who moves an order. `system`: payment results, deadlines, jobs. */
export type OrderActor = UserRole | "system";

const SHOP = ["staff", "admin"] as const;

type Targets = Partial<Record<OrderStatus, ReadonlyArray<OrderActor>>>;

/** From -> to -> who may do it. What is not listed here never happens. */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, Targets> = {
  pending_payment: {
    // VNPay reported the money.
    pending: ["system"],
    // 15 minutes are over, the payment failed, or the customer gave up.
    cancelled: ["system", "customer"],
  },
  pending: {
    confirmed: SHOP,
    cancelled: ["customer", ...SHOP],
  },
  confirmed: {
    shipping: SHOP,
    cancelled: SHOP,
  },
  shipping: {
    delivered: SHOP,
    // Delivery failed and the goods came back.
    cancelled: SHOP,
  },
  delivered: {
    // After 7 days, or closed by the shop.
    completed: ["system", ...SHOP],
  },
  completed: {},
  cancelled: {},
};

export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  actor: OrderActor,
): boolean {
  return ALLOWED_TRANSITIONS[from][to]?.includes(actor) ?? false;
}

/** What has to be filled in for a change, on top of being allowed. */
export function transitionRequires(
  from: OrderStatus,
  to: OrderStatus,
): "tracking_code" | "reason" | null {
  if (from === "confirmed" && to === "shipping") return "tracking_code";
  // The customer has been told the order is coming, so they are told why not.
  if ((from === "confirmed" || from === "shipping") && to === "cancelled") {
    return "reason";
  }
  return null;
}

/** First status of an order: VNPay orders wait for the money (PLAN 6.5). */
export function initialStatus(method: PaymentMethod): OrderStatus {
  return method === "vnpay" ? "pending_payment" : "pending";
}

export const PAYMENT_WINDOW_MINUTES = 15;
export const PAYMENT_WINDOW_MS = PAYMENT_WINDOW_MINUTES * 60 * 1000;

/** Orders are settled 7 days after delivery; returns end then too. */
export const COMPLETE_AFTER_DAYS = 7;
export const COMPLETE_AFTER_MS = COMPLETE_AFTER_DAYS * 24 * 60 * 60 * 1000;

type PaymentClock = { status: OrderStatus; paymentExpiresAt: number | null };

/** Unpaid and past its deadline: has to be cancelled (PLAN 6.11). */
export function isPaymentOverdue(order: PaymentClock, now: number): boolean {
  return (
    order.status === "pending_payment" &&
    order.paymentExpiresAt !== null &&
    now >= order.paymentExpiresAt
  );
}

/** "Thanh toán lại" is offered while the order waits and has time left. */
export function canPayNow(order: PaymentClock, now: number): boolean {
  return order.status === "pending_payment" && !isPaymentOverdue(order, now);
}

/** Delivered 7 days ago or more: becomes `completed` by itself. */
export function isReadyToComplete(
  order: { status: OrderStatus; deliveredAt: number | null },
  now: number,
): boolean {
  return (
    order.status === "delivered" &&
    order.deliveredAt !== null &&
    now >= order.deliveredAt + COMPLETE_AFTER_MS
  );
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Chờ thanh toán",
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao",
  delivered: "Đã giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: "Tiền mặt khi nhận hàng (COD)",
  vnpay: "VNPay",
};

/** Reasons a customer picks from; the key travels, the text is stored. */
export const CUSTOMER_CANCEL_REASONS = {
  changed_mind: "Không muốn mua nữa",
  wrong_item: "Đặt nhầm sản phẩm hoặc số lượng",
  wrong_address: "Muốn đổi địa chỉ nhận hàng",
  payment: "Muốn đổi cách thanh toán",
  other: "Lý do khác",
} as const;
export type CustomerCancelReason = keyof typeof CUSTOMER_CANCEL_REASONS;

/** Changes somebody may make by hand now, in the order of the life cycle. */
export const nextStatuses = (
  from: OrderStatus,
  actor: OrderActor,
): OrderStatus[] =>
  ORDER_STATUSES.filter((to) => canTransition(from, to, actor));

/** Buttons of the admin order page. */
export const ORDER_STEP_LABELS: Partial<Record<OrderStatus, string>> = {
  confirmed: "Xác nhận đơn",
  shipping: "Giao cho vận chuyển",
  delivered: "Đánh dấu đã giao",
  completed: "Chốt hoàn tất",
  cancelled: "Hủy đơn",
};
