import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { OrderStatus } from "@/lib/domain/enums";
import { ORDER_STATUS_LABELS } from "@/lib/domain/order-status";

const TONES: Record<OrderStatus, BadgeTone> = {
  pending_payment: "warn",
  pending: "neutral",
  confirmed: "solid",
  shipping: "solid",
  delivered: "ok",
  completed: "ok",
  cancelled: "danger",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={TONES[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}
