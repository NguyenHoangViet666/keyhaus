"use server";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction, formObject } from "@/lib/admin/action";
import { adjustStock } from "@/lib/admin/inventory";
import { STAFF_ROLES } from "@/lib/auth/types";
import { publishFromAction } from "@/lib/orders/publish";
import { adjustStockSchema } from "@/lib/validation/admin/inventory";

/** Stock: staff and admin (PLAN 7.5). */
export async function adjustStockAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/inventory",
      schema: adjustStockSchema,
      input: formObject(formData),
    },
    async (data, actor) => {
      const { sku, stock, ...effects } = await adjustStock(
        actor,
        data,
        new Date(),
      );
      publishFromAction(effects);
      const mails = effects.mailIds.length;
      return {
        data: undefined,
        message:
          `${sku} còn ${stock} trong kho.` +
          (mails > 0 ? ` Đã báo ${mails} khách đang chờ hàng.` : ""),
      };
    },
  );
}
