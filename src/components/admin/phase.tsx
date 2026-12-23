import { Badge, type BadgeTone } from "@/components/ui/badge";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { PHASE_LABELS, type Phase } from "@/lib/domain/schedule";

const TONES: Record<Phase, BadgeTone> = {
  running: "ok",
  upcoming: "warn",
  ended: "neutral",
  off: "neutral",
};

export function PhaseBadge({ phase }: { phase: Phase }) {
  return <Badge tone={TONES[phase]}>{PHASE_LABELS[phase]}</Badge>;
}

/** "Từ 09:00 23/12/2026 / đến 21:00 24/12/2026", Vietnam time. */
export function WindowText({
  startsAt,
  endsAt,
}: {
  startsAt: number | null;
  endsAt: number | null;
}) {
  if (startsAt === null && endsAt === null) return "Không giới hạn";
  return (
    <span className="whitespace-nowrap tabular">
      {startsAt === null ? null : (
        <span className="block">Từ {formatDateTimeVN(new Date(startsAt))}</span>
      )}
      {endsAt === null ? null : (
        <span className="block">đến {formatDateTimeVN(new Date(endsAt))}</span>
      )}
    </span>
  );
}
