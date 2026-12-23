/**
 * Where something with a switch and a time window stands: flash sales,
 * coupons and banners. A missing end is open.
 */

export type Scheduled = {
  isActive: boolean;
  startsAt: number | null;
  endsAt: number | null;
};

export const PHASES = ["running", "upcoming", "ended", "off"] as const;
export type Phase = (typeof PHASES)[number];

/** `startsAt <= now < endsAt` means running, as everywhere (PLAN 6.1). */
export function phaseOf(
  { isActive, startsAt, endsAt }: Scheduled,
  now: number,
): Phase {
  if (endsAt !== null && now >= endsAt) return "ended";
  if (!isActive) return "off";
  return startsAt !== null && now < startsAt ? "upcoming" : "running";
}

export const PHASE_LABELS: Record<Phase, string> = {
  running: "Đang chạy",
  upcoming: "Sắp tới",
  ended: "Đã kết thúc",
  off: "Đang tắt",
};
