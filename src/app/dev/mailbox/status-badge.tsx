import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { OutboxEmailStatus } from "@/lib/domain/enums";

const LOOK: Record<OutboxEmailStatus, { tone: BadgeTone; label: string }> = {
  dev: { tone: "neutral", label: "Dev" },
  queued: { tone: "warn", label: "Chờ gửi" },
  sent: { tone: "ok", label: "Đã gửi" },
  failed: { tone: "danger", label: "Lỗi" },
};

export function MailStatusBadge({ status }: { status: OutboxEmailStatus }) {
  const look = LOOK[status];
  return <Badge tone={look.tone}>{look.label}</Badge>;
}
