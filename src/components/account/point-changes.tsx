import Link from "next/link";

import type { PointChangeDTO } from "@/lib/data/after-sales-types";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import {
  formatPoints,
  formatPointsDelta,
  POINT_REASON_LABELS,
} from "@/lib/domain/points";

/** The points ledger as ruled rows: what happened, how much, what is left. */
export function PointChanges({ changes }: { changes: PointChangeDTO[] }) {
  return (
    <ul className="border-t border-ink">
      {changes.map((change) => (
        <li
          key={change.id}
          className="flex items-start justify-between gap-4 border-b border-rule py-3 text-sm leading-6"
        >
          <div className="flex min-w-0 flex-col">
            <p className="font-medium">{POINT_REASON_LABELS[change.reason]}</p>
            {change.orderCode ? (
              <Link
                href={`/account/orders/${change.orderCode}`}
                className="inline-flex min-h-6 items-center self-start font-mono tabular underline underline-offset-4"
              >
                <span className="sr-only">Đơn </span>
                {change.orderCode}
              </Link>
            ) : null}
            <Note change={change} />
            <time
              dateTime={new Date(change.at).toISOString()}
              className="font-mono text-xs leading-5 text-ink-2 tabular"
            >
              {formatDateTimeVN(new Date(change.at))}
            </time>
          </div>
          <p className="flex shrink-0 flex-col items-end font-mono tabular">
            <span className="text-base font-semibold">
              {formatPointsDelta(change.delta)}
            </span>
            <span className="text-xs leading-5 text-ink-2">
              Còn {formatPoints(change.balanceAfter)}
            </span>
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Notes of ordinary order entries repeat the label and the code. The others
 * say something: why the shop changed the points, or that some had already
 * been spent.
 */
function Note({ change }: { change: PointChangeDTO }) {
  const { note, reason } = change;
  const repeats = reason === "order_earned" || reason === "order_redeemed";
  if (!note || repeats || reason === "order_cancel_refund") return null;
  return <p className="wrap-anywhere text-ink-2">{note}</p>;
}
