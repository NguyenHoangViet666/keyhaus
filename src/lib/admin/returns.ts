import "server-only";

import { and, eq, ne, sql } from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import {
  orderEvents,
  orderItems,
  orders,
  pointLedger,
  returnItems,
  returnRequests,
  users,
} from "@/lib/db/schema";
import { withTransaction, type DbOrTx } from "@/lib/db/tx";
import { diffFields } from "@/lib/domain/audit";
import type { ReturnStatus } from "@/lib/domain/enums";
import { formatVnd } from "@/lib/domain/money";
import { sumUnits } from "@/lib/domain/orders";
import { formatPoints, pointsChangeOnRefund } from "@/lib/domain/points";
import {
  canMoveReturn,
  proposedRefund,
  refundLimit,
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  RETURN_TRANSITIONS,
} from "@/lib/domain/returns";
import { getEnv } from "@/lib/env";
import { changeStock } from "@/lib/inventory/movements";
import {
  returnApprovedEmail,
  returnClosedEmail,
  returnReceivedEmail,
  returnRefundedEmail,
  returnRejectedEmail,
  type ReturnMailData,
} from "@/lib/mail/return-templates";
import type { EmailTemplate } from "@/lib/mail/templates";
import { queueMail } from "@/lib/mail/transport";
import type { OrderEffects } from "@/lib/orders/effects";
import { lockOrder, ORDER_TX } from "@/lib/orders/locks";

import { fieldRefusal, Refusal } from "./refusal";

export type ReturnMove = {
  code: string;
} & (
  | { to: "approved"; note: string | null }
  | { to: "rejected"; reason: string }
  | { to: "received" }
  | { to: "refunded"; amount: number }
);

/** Money already sent back for other returns of the same order. */
export async function refundedBefore(
  executor: DbOrTx,
  orderId: number,
  exceptRequestId: number,
): Promise<number> {
  const [row] = await executor
    .select({
      total: sql`COALESCE(SUM(${returnRequests.refundAmount}), 0)`.mapWith(
        Number,
      ),
    })
    .from(returnRequests)
    .where(
      and(
        eq(returnRequests.orderId, orderId),
        eq(returnRequests.status, "refunded"),
        ne(returnRequests.id, exceptRequestId),
      ),
    );
  return row?.total ?? 0;
}

/**
 * One step of a return request (PLAN 6.9). The order is locked before the
 * request, like when the customer sends one, so counting units and changing
 * the status never overlap.
 */
export function moveReturn(
  actor: AdminActor,
  move: ReturnMove,
  now: Date,
): Promise<OrderEffects> {
  return withTransaction(async (tx) => {
    const [found] = await tx
      .select({ id: returnRequests.id, orderId: returnRequests.orderId })
      .from(returnRequests)
      .where(eq(returnRequests.code, move.code));
    const locked = found ? await lockOrder(tx, found.orderId) : null;
    if (!found || !locked) throw new Refusal("Không có yêu cầu này.");
    const { order, user } = locked;
    const [request] = await tx
      .select()
      .from(returnRequests)
      .where(eq(returnRequests.id, found.id))
      .for("update");
    if (!request) throw new Refusal("Không có yêu cầu này.");
    if (!canMoveReturn(request.status, move.to)) {
      throw new Refusal(
        `Yêu cầu đang ở trạng thái "${RETURN_STATUS_LABELS[request.status]}" nên không chuyển sang "${RETURN_STATUS_LABELS[move.to]}" được.`,
      );
    }
    const items = await tx
      .select({
        variantId: orderItems.variantId,
        productName: orderItems.productName,
        variantName: orderItems.variantName,
        unitPrice: orderItems.unitPrice,
        quantity: returnItems.quantity,
      })
      .from(returnItems)
      .innerJoin(orderItems, eq(orderItems.id, returnItems.orderItemId))
      .where(eq(returnItems.returnRequestId, request.id));

    const effects: OrderEffects = { productIds: [], mailIds: [] };
    const changes: {
      status: ReturnStatus;
      adminNote?: string | null;
      refundAmount?: number;
    } = { status: move.to };
    let mail: (data: ReturnMailData) => EmailTemplate;
    let extraChanges = {};

    switch (move.to) {
      case "approved":
        changes.adminNote = move.note;
        mail = (data) => returnApprovedEmail(data, move.note);
        break;

      case "rejected":
        changes.adminNote = move.reason;
        mail = (data) => returnRejectedEmail(data, move.reason);
        break;

      case "received": {
        const stock = await changeStock(
          tx,
          sumUnits(
            items.map((item) => ({
              id: item.variantId,
              quantity: item.quantity,
            })),
          ).map(({ id, quantity }) => ({ variantId: id, delta: quantity })),
          {
            reason: "return",
            ref: { type: "return_request", id: request.id },
            note: `Hàng trả ${request.code}`,
            actorId: actor.id,
          },
          now,
        );
        if (!stock.ok) throw new Error(`${request.code}: stock went down`);
        effects.productIds.push(...stock.productIds);
        effects.mailIds.push(...stock.mailIds);
        mail = returnReceivedEmail;
        break;
      }

      case "refunded": {
        const before = await refundedBefore(tx, order.id, request.id);
        const limit = refundLimit(order, before);
        if (move.amount > limit) {
          throw fieldRefusal(
            "amount",
            before > 0
              ? `Tối đa ${formatVnd(limit)}: đơn này đã được hoàn ${formatVnd(before)}`
              : `Tối đa ${formatVnd(limit)}, bằng số tiền của cả đơn`,
          );
        }
        if (move.amount === 0 && proposedRefund(order, items, before) > 0) {
          throw fieldRefusal(
            "amount",
            "Yêu cầu này còn tiền phải hoàn, nhập từ 1₫ trở lên",
          );
        }
        const [earned] = await tx
          .select({
            points: sql`COALESCE(SUM(${pointLedger.delta}), 0)`.mapWith(Number),
          })
          .from(pointLedger)
          .where(
            and(
              eq(pointLedger.orderId, order.id),
              eq(pointLedger.reason, "order_earned"),
            ),
          );
        const points = pointsChangeOnRefund({
          balance: user.pointsBalance,
          pointsEarned: earned?.points ?? 0,
          paidForGoods:
            order.subtotal - order.discountTotal - order.pointsDiscount,
          refundAmount: move.amount,
          refundedBefore: before,
        });
        if (points) {
          const short =
            points.shortfall > 0
              ? `, thiếu ${formatPoints(points.shortfall)} vì đã dùng`
              : "";
          await tx
            .update(users)
            .set({ pointsBalance: points.balanceAfter, updatedAt: now })
            .where(eq(users.id, user.id));
          await tx.insert(pointLedger).values({
            userId: user.id,
            delta: points.delta,
            reason: points.reason,
            orderId: order.id,
            note: `Thu hồi điểm hàng trả ${request.code}${short}`,
            balanceAfter: points.balanceAfter,
            createdAt: now,
          });
          extraChanges = {
            customer_points: [user.pointsBalance, points.balanceAfter],
          };
        }
        await tx
          .update(orders)
          .set({
            // Partly refunded orders stay "paid".
            paymentStatus:
              move.amount > 0 && move.amount === limit
                ? "refunded"
                : order.paymentStatus,
            updatedAt: now,
          })
          .where(eq(orders.id, order.id));
        await tx.insert(orderEvents).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          note:
            move.amount > 0
              ? `Shop đã hoàn ${formatVnd(move.amount)} cho yêu cầu đổi trả ${request.code}`
              : `Shop đã nhận hàng trả ${request.code}, không còn khoản nào phải hoàn`,
          actorId: actor.id,
          createdAt: now,
        });
        changes.refundAmount = move.amount;
        mail = (data) =>
          move.amount > 0
            ? returnRefundedEmail(data, {
                amount: move.amount,
                pointsTaken: Math.abs(points?.delta ?? 0),
              })
            : returnClosedEmail(data, {
                refunded: limit === 0 && before > 0 ? before : null,
              });
        break;
      }
    }

    await tx
      .update(returnRequests)
      .set({
        ...changes,
        // Rejected or refunded: nothing is left to do.
        ...(RETURN_TRANSITIONS[move.to].length === 0
          ? { resolvedBy: actor.id, resolvedAt: now }
          : {}),
        updatedAt: now,
      })
      .where(eq(returnRequests.id, request.id));
    await audit(
      tx,
      actor,
      {
        action: "return.status_change",
        entityType: "return_request",
        entityId: request.id,
        changes: {
          ...diffFields(
            Object.fromEntries(
              Object.keys(changes).map((key) => [
                key,
                request[key as keyof typeof request],
              ]),
            ),
            changes,
          ),
          ...extraChanges,
        },
      },
      now,
    );
    const template = mail({
      code: request.code,
      orderCode: order.code,
      customerName: user.fullName,
      returnsUrl: new URL("/account/returns", getEnv().APP_URL).href,
      reason: RETURN_REASON_LABELS[request.reason],
      note: request.note,
      items,
    });
    effects.mailIds.push(await queueMail({ to: user.email, ...template }, tx));
    return effects;
  }, ORDER_TX);
}
