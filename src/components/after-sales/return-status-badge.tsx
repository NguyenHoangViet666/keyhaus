import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { ReturnStatus } from "@/lib/domain/enums";
import { RETURN_STATUS_LABELS } from "@/lib/domain/returns";

const TONES: Record<ReturnStatus, BadgeTone> = {
  requested: "neutral",
  approved: "solid",
  received: "solid",
  refunded: "ok",
  rejected: "danger",
};

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return <Badge tone={TONES[status]}>{RETURN_STATUS_LABELS[status]}</Badge>;
}
