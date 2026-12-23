import { z } from "zod";

import { USER_ROLES } from "@/lib/domain/enums";

import { formDelta, formId, formText } from "./common";

export const changeRoleSchema = z.object({
  id: formId,
  role: z.enum(USER_ROLES, { error: "Chọn vai trò" }),
});
export type ChangeRoleInput = z.output<typeof changeRoleSchema>;

export const lockUserSchema = z.object({
  id: formId,
  reason: formText("lý do khóa", 255),
});
export type LockUserInput = z.output<typeof lockUserSchema>;

/** Most points somebody can hand out in one go: 10 triệu đồng. */
export const MAX_POINTS_ADJUST = 100_000;

export const adjustPointsSchema = z.object({
  id: formId,
  delta: formDelta("số điểm", MAX_POINTS_ADJUST),
  note: formText("ghi chú", 255),
});
export type AdjustPointsInput = z.output<typeof adjustPointsSchema>;
