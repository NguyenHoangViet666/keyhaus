import "server-only";

import type { Tx } from "@/lib/db/tx";
import { getEnv } from "@/lib/env";
import type { OrderMailData } from "@/lib/mail/order-templates";
import type { EmailTemplate } from "@/lib/mail/templates";
import { queueMail } from "@/lib/mail/transport";

import type { LockedUser, OrderItemRow, OrderRow } from "./locks";

/** Queues a mail about an order for its customer. Returns the outbox id. */
export function queueOrderMail(
  tx: Tx,
  user: LockedUser,
  order: OrderRow,
  items: ReadonlyArray<
    Pick<
      OrderItemRow,
      "productName" | "variantName" | "unitPrice" | "quantity" | "lineTotal"
    >
  >,
  template: (data: OrderMailData) => EmailTemplate,
): Promise<number> {
  const data: OrderMailData = {
    code: order.code,
    customerName: user.fullName,
    orderUrl: new URL(`/account/orders/${order.code}`, getEnv().APP_URL).href,
    paymentMethod: order.paymentMethod,
    items: [...items],
    subtotal: order.subtotal,
    discountTotal: order.discountTotal,
    couponCode: order.couponCode,
    pointsUsed: order.pointsUsed,
    pointsDiscount: order.pointsDiscount,
    shippingFee: order.shippingFee,
    total: order.total,
    ship: {
      name: order.shipName,
      phone: order.shipPhone,
      street: order.shipStreet,
      ward: order.shipWard,
      provinceName: order.shipProvinceName,
    },
  };
  return queueMail({ to: user.email, ...template(data) }, tx);
}
