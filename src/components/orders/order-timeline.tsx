import { cn } from "@/lib/cn";
import type { OrderEventDTO } from "@/lib/data/order-types";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { ORDER_STATUS_LABELS } from "@/lib/domain/order-status";

/** What happened to the order, newest first. */
export function OrderTimeline({ events }: { events: OrderEventDTO[] }) {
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
              className="absolute top-3 bottom-[-0.375rem] left-[5px] w-px bg-rule-strong"
            />
          ) : null}
          <span
            aria-hidden
            className={cn(
              "relative mt-1 size-[11px] shrink-0 border border-ink",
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
