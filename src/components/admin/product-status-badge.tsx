import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { ProductStatus } from "@/lib/domain/enums";
import { PRODUCT_STATUS_LABELS } from "@/lib/domain/product-rules";

const TONES: Record<ProductStatus, BadgeTone> = {
  draft: "warn",
  active: "ok",
  archived: "neutral",
};

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return <Badge tone={TONES[status]}>{PRODUCT_STATUS_LABELS[status]}</Badge>;
}
