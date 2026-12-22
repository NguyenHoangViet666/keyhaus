/** Time left on a flash sale, split for display. Pure. */

export type TimeLeft = { days: number; clock: string };

const two = (value: number) => String(value).padStart(2, "0");

/** 8_073_000 -> `{ days: 0, clock: "02:14:33" }`. Never negative. */
export function timeLeft(milliseconds: number): TimeLeft {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return {
    days,
    clock: `${two(hours)}:${two(minutes)}:${two(seconds % 60)}`,
  };
}
