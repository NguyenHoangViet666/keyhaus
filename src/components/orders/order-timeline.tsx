import { cn } from "@/lib/cn";
import type { OrderEventDTO } from "@/lib/data/order-types";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { ORDER_STATUS_LABELS } from "@/lib/domain/order-status";

/** Milliseconds between two steps drawing themselves, for at most this many. */
const STEP_MS = 90;
const DRAWN_STEPS = 6;

/**
 * What happened to the order, newest first. The line grows from the oldest
 * step up to the current one; the text is there from the start.
 */
export function OrderTimeline({ events }: { events: OrderEventDTO[] }) {
  // Steps from the oldest one, or from the last few of a long history.
  const oldest = Math.min(events.length, DRAWN_STEPS) - 1;
  const delay = (index: number) => ({
    animationDelay: `${Math.max(oldest - index, 0) * STEP_MS}ms`,
  });
  return (
    <ol className="flex flex-col">
      {events.toReversed().map((event, index) => (
        <li
          key={event.id}
          className="relative flex gap-4 pb-5 text-sm leading-5 last:pb-0"
        >
          {index < events.length - 1 ? (
            <span
              aria-hidden
              style={delay(index)}
              className="absolute top-3 bottom-[-0.375rem] left-[5px] w-px origin-bottom animate-line-up bg-rule-strong"
            />
          ) : null}
          <span
            aria-hidden
            style={delay(index)}
            className={cn(
              "relative mt-1 size-[11px] shrink-0 animate-mark-in border border-ink",
              index === 0 ? "bg-ink" : "bg-paper",
            )}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className={index === 0 ? "font-semibold" : "font-medium"}>
              {event.status ? ORDER_STATUS_LABELS[event.status] : "Ghi chú"}
            </p>
            {event.note ? (
              <p className="break-words text-ink-2">{event.note}</p>
            ) : null}
            <time
              dateTime={new Date(event.at).toISOString()}
              className="font-mono text-xs text-ink-2 tabular"
            >
              {formatDateTimeVN(new Date(event.at))}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}
