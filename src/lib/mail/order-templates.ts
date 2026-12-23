import { addressLine } from "../domain/addresses";
import type { PaymentMethod } from "../domain/enums";
import { formatVnd } from "../domain/money";
import { formatPoints } from "../domain/points";
import { PAYMENT_METHOD_LABELS } from "../domain/order-status";
import { renderEmail, type EmailReceipt } from "./layout";
import type { EmailTemplate } from "./templates";

/** Mails about an order (PLAN 6.5). Pure: the caller read everything. */

export type OrderMailData = {
  code: string;
  customerName: string;
  /** Page of the order in the customer's account. */
  orderUrl: string;
  paymentMethod: PaymentMethod;
  items: {
    productName: string;
    variantName: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
  subtotal: number;
  discountTotal: number;
  couponCode: string | null;
  pointsUsed: number;
  pointsDiscount: number;
  shippingFee: number;
  total: number;
  ship: {
    name: string;
    phone: string;
    street: string;
    ward: string;
    provinceName: string;
  };
};

function receiptOf(order: OrderMailData): EmailReceipt {
  const totals: EmailReceipt["totals"] = [
    { label: "Tạm tính", amount: formatVnd(order.subtotal) },
  ];
  if (order.discountTotal > 0) {
    totals.push({
      label: `Mã ${order.couponCode ?? "giảm giá"}`,
      amount: `-${formatVnd(order.discountTotal)}`,
    });
  }
  if (order.pointsDiscount > 0) {
    totals.push({
      label: `Dùng ${formatPoints(order.pointsUsed)}`,
      amount: `-${formatVnd(order.pointsDiscount)}`,
    });
  }
  totals.push(
    {
      label: "Phí giao hàng",
      amount:
        order.shippingFee === 0 ? "Miễn phí" : formatVnd(order.shippingFee),
    },
    { label: "Tổng cộng", amount: formatVnd(order.total), strong: true },
  );
  return {
    lines: order.items.map((item) => ({
      name: item.productName,
      detail: `${item.variantName}, ${item.quantity} × ${formatVnd(item.unitPrice)}`,
      amount: formatVnd(item.lineTotal),
    })),
    totals,
  };
}

const seeOrder = (order: OrderMailData) => ({
  label: "Xem đơn hàng",
  url: order.orderUrl,
});

/** COD: when the order is placed. VNPay: when the money has arrived. */
export function orderConfirmationEmail(order: OrderMailData): EmailTemplate {
  const { ship } = order;
  const paid = order.paymentMethod === "vnpay";
  const heading = `Đã nhận đơn ${order.code}`;
  const rendered = renderEmail({
    preheader: `${order.items.length} dòng hàng, tổng ${formatVnd(order.total)}.`,
    heading,
    paragraphs: [
      `Chào ${order.customerName},`,
      paid
        ? `KeyHaus đã nhận đơn hàng và khoản thanh toán ${formatVnd(order.total)} qua VNPay. Shop sẽ xác nhận đơn rồi giao cho đơn vị vận chuyển.`
        : `KeyHaus đã nhận đơn hàng. Shop sẽ xác nhận đơn rồi giao cho đơn vị vận chuyển, bạn trả ${formatVnd(order.total)} khi nhận hàng.`,
      `Giao tới: ${ship.name}, ${ship.phone}, ${addressLine(ship)}.`,
      `Thanh toán: ${PAYMENT_METHOD_LABELS[order.paymentMethod]}.`,
    ],
    receipt: receiptOf(order),
    action: seeOrder(order),
    footnotes: [
      "Bạn có thể tự hủy đơn trong trang đơn hàng khi shop chưa xác nhận.",
    ],
  });
  return { subject: `${heading}, tổng ${formatVnd(order.total)}`, ...rendered };
}

export function orderCancelledEmail(
  order: OrderMailData,
  cancelled: {
    reason: string;
    /** Money the shop received and has to send back. */
    refundDue: number;
  },
): EmailTemplate {
  const heading = `Đơn ${order.code} đã hủy`;
  const back = [
    order.couponCode === null ? null : `mã ${order.couponCode}`,
    order.pointsUsed === 0 ? null : formatPoints(order.pointsUsed),
  ].filter((part) => part !== null);
  const paragraphs = [
    `Chào ${order.customerName},`,
    `Đơn hàng ${order.code} đã được hủy. Lý do: ${cancelled.reason}`,
  ];
  if (cancelled.refundDue > 0) {
    paragraphs.push(
      `Bạn đã thanh toán ${formatVnd(cancelled.refundDue)} cho đơn này. Shop sẽ hoàn lại khoản đó.`,
    );
  }
  if (back.length > 0) {
    paragraphs.push(`Đã trả lại ${back.join(" và ")} cho tài khoản của bạn.`);
  }
  const rendered = renderEmail({
    preheader: cancelled.reason,
    heading,
    paragraphs,
    receipt: receiptOf(order),
    action: seeOrder(order),
  });
  return { subject: heading, ...rendered };
}

/** Money that arrived for an order that can no longer take it. */
export function refundDueEmail(
  order: OrderMailData,
  amount: number,
): EmailTemplate {
  const heading = `Đơn ${order.code}: shop sẽ hoàn ${formatVnd(amount)}`;
  const rendered = renderEmail({
    preheader: "VNPay báo có thanh toán, nhưng đơn không nhận được nữa.",
    heading,
    paragraphs: [
      `Chào ${order.customerName},`,
      `VNPay vừa báo khoản thanh toán ${formatVnd(amount)} cho đơn ${order.code}, nhưng lúc đó đơn đã hủy hoặc đã được thanh toán trước đó.`,
      "Shop đã ghi nhận khoản này và sẽ hoàn lại. Nếu vẫn cần hàng, bạn đặt đơn mới giúp shop.",
    ],
    action: seeOrder(order),
  });
  return { subject: heading, ...rendered };
}
