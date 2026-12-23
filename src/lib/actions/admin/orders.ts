"use server";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction, formObject } from "@/lib/admin/action";
import {
  changeTracking,
  markPaymentRefunded,
  moveOrder,
} from "@/lib/admin/orders";
import { moveReturn } from "@/lib/admin/returns";
import { STAFF_ROLES } from "@/lib/auth/types";
import { ORDER_STATUS_LABELS } from "@/lib/domain/order-status";
import { RETURN_STATUS_LABELS } from "@/lib/domain/returns";
import { publishFromAction } from "@/lib/orders/publish";
import {
  changeTrackingSchema,
  markRefundedSchema,
  moveOrderSchema,
  moveReturnSchema,
} from "@/lib/validation/admin/orders";

/** Orders and returns: staff and admin (PLAN 7.5). */

export async function moveOrderAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/orders",
      schema: moveOrderSchema,
      input: formObject(formData),
    },
    async (data, actor) => {
      const effects = await moveOrder(
        actor,
        { trackingCode: null, carrier: null, reason: null, ...data },
        new Date(),
      );
      publishFromAction(effects);
      return {
        data: undefined,
        message: `Đơn ${data.code}: ${ORDER_STATUS_LABELS[data.to]}.`,
      };
    },
  );
}

export async function changeTrackingAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/orders",
      schema: changeTrackingSchema,
      input: formObject(formData),
    },
    async (data, actor) => {
      await changeTracking(actor, data, new Date());
      return { data: undefined, message: "Đã sửa mã vận đơn." };
    },
  );
}

export async function markRefundedAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/orders",
      schema: markRefundedSchema,
      input: formObject(formData),
    },
    async (data, actor) => {
      publishFromAction(await markPaymentRefunded(actor, data, new Date()));
      return { data: undefined, message: "Đã đánh dấu hoàn tiền." };
    },
  );
}

export async function moveReturnAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/returns",
      schema: moveReturnSchema,
      input: formObject(formData),
    },
    async (data, actor) => {
      publishFromAction(await moveReturn(actor, data, new Date()));
      return {
        data: undefined,
        message: `Yêu cầu ${data.code}: ${RETURN_STATUS_LABELS[data.to]}.`,
      };
    },
  );
}
