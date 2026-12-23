import { moveOrderAction } from "@/lib/actions/admin/orders";
import type { OrderStatus, UserRole } from "@/lib/domain/enums";
import {
  nextStatuses,
  ORDER_STEP_LABELS,
  transitionRequires,
} from "@/lib/domain/order-status";

import { ActionDialog } from "./action-dialog";
import type { FieldSpec } from "./fields";

export const TRACKING_FIELDS: ReadonlyArray<FieldSpec> = [
  {
    type: "text",
    name: "trackingCode",
    label: "Mã vận đơn",
    required: true,
    maxLength: 40,
    mono: true,
  },
  {
    type: "text",
    name: "carrier",
    label: "Đơn vị vận chuyển",
    maxLength: 40,
  },
];

const DESCRIPTIONS: Partial<Record<OrderStatus, string>> = {
  confirmed:
    "Khách nhận email xác nhận và không tự hủy đơn được nữa. Bắt đầu đóng gói.",
  shipping: "Khách nhận email kèm mã vận đơn.",
  delivered:
    "Điểm thưởng được cộng cho khách, đơn COD chuyển thành đã thanh toán. Không quay lại được.",
  completed: "Khách không gửi yêu cầu đổi trả cho đơn này được nữa.",
  cancelled:
    "Tồn kho, suất flash sale, mã giảm giá và điểm đã dùng được trả lại. Đơn hủy rồi không mở lại được.",
};

/** Buttons for exactly the steps `ALLOWED_TRANSITIONS` gives this person. */
export function OrderSteps({
  order,
  role,
}: {
  order: { code: string; status: OrderStatus; paid: boolean };
  role: UserRole;
}) {
  const steps = nextStatuses(order.status, role);
  if (steps.length === 0) {
    return (
      <p className="text-sm text-ink-2">
        {order.status === "pending_payment"
          ? "Đơn đang chờ khách thanh toán VNPay. Quá 15 phút thì tự hủy."
          : "Đơn đã kết thúc, không còn bước nào."}
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {steps.map((to) => {
        const label = ORDER_STEP_LABELS[to] ?? to;
        const cancels = to === "cancelled";
        const reasonNeeded = transitionRequires(order.status, to) === "reason";
        const fields: ReadonlyArray<FieldSpec> =
          to === "shipping"
            ? TRACKING_FIELDS
            : cancels
              ? [
                  {
                    type: "textarea",
                    name: "reason",
                    label: "Lý do hủy",
                    hint: "Khách đọc được lý do này trong email và trang đơn hàng.",
                    required: reasonNeeded,
                    maxLength: 255,
                    rows: 3,
                  },
                ]
              : [];
        return (
          <ActionDialog
            key={to}
            trigger={label}
            variant={cancels ? "ghost" : "primary"}
            size="md"
            title={`${label} ${order.code}?`}
            description={
              cancels && order.paid
                ? `${DESCRIPTIONS.cancelled} Khách đã thanh toán nên shop phải hoàn tiền.`
                : DESCRIPTIONS[to]
            }
            action={moveOrderAction}
            hidden={{ code: order.code, to }}
            fields={fields}
            submitLabel={label}
            danger={cancels}
          />
        );
      })}
    </div>
  );
}
