import { z } from "zod";

import { PRODUCT_LIMITS } from "@/lib/domain/product-rules";
import { MANUAL_REASONS } from "@/lib/domain/stock";

import { blankToNull, formDelta, formId, formText } from "./common";

export const adjustStockSchema = z
  .object({
    variantId: formId,
    delta: formDelta("số lượng", PRODUCT_LIMITS.stock),
    reason: z.enum(MANUAL_REASONS, { error: "Chọn lý do" }),
    note: blankToNull(formText("ghi chú", 255)),
  })
  .superRefine(({ delta, reason, note }, ctx) => {
    if (reason === "restock" && delta < 0) {
      ctx.addIssue({
        code: "custom",
        path: ["delta"],
        message: "Nhập hàng thì số lượng phải lớn hơn 0",
      });
    }
    // Somebody will ask in a month why the numbers did not match.
    if (reason === "adjustment" && note === null) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Ghi lý do điều chỉnh",
      });
    }
  });
export type AdjustStockInput = z.output<typeof adjustStockSchema>;
