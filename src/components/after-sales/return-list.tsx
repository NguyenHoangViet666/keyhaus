import Link from "next/link";

import type { ReturnDTO } from "@/lib/data/after-sales-types";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { formatVnd } from "@/lib/domain/money";
import { RETURN_REASON_LABELS } from "@/lib/domain/returns";

import { ReturnStatusBadge } from "./return-status-badge";

/** Where the request stands and what happens next (PLAN 6.9). */
function progress({ status, refundAmount }: ReturnDTO): string | null {
  switch (status) {
    case "requested":
      return "Shop đang xem yêu cầu. Bạn cứ giữ hàng, chưa cần gửi về.";
    case "approved":
      return "Shop đồng ý nhận lại hàng và đang chờ bạn gửi về.";
    case "received":
      return "Shop đã nhận lại hàng và đang hoàn tiền cho bạn.";
    case "refunded":
      if (refundAmount === null) return "Shop đã hoàn tiền.";
      return refundAmount === 0
        ? "Shop đã nhận lại hàng. Không còn khoản nào phải hoàn."
        : `Shop đã hoàn ${formatVnd(refundAmount)}.`;
    case "rejected":
      return null;
  }
}

/** Return requests as ruled rows, each with everything there is to know. */
export function ReturnList({ returns }: { returns: ReturnDTO[] }) {
  return (
    <ul className="border-t border-ink">
      {returns.map((request) => (
        <li
          key={request.code}
          className="flex flex-col gap-3 border-b border-rule py-5 text-sm leading-6"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 className="font-mono text-base leading-6 font-semibold tracking-normal tabular">
              <span className="sr-only">Yêu cầu </span>
              {request.code}
            </h2>
            <ReturnStatusBadge status={request.status} />
          </div>
          <p className="text-ink-2">
            Đơn{" "}
            <Link
              href={`/account/orders/${request.orderCode}`}
              className="font-mono text-ink tabular underline underline-offset-4"
            >
              {request.orderCode}
            </Link>
            , gửi lúc{" "}
            <time
              dateTime={new Date(request.requestedAt).toISOString()}
              className="font-mono tabular"
            >
              {formatDateTimeVN(new Date(request.requestedAt))}
            </time>
          </p>
          <ul>
            {request.items.map((item) => (
              <li key={item.id} className="break-words">
                <span className="font-mono tabular">{item.quantity} ×</span>{" "}
                {item.productName}
                <span className="text-ink-2">, {item.variantName}</span>
              </li>
            ))}
          </ul>
          <div className="text-ink-2">
            <p>Lý do: {RETURN_REASON_LABELS[request.reason]}</p>
            {request.note ? (
              <p className="max-w-prose wrap-anywhere whitespace-pre-line">
                Ghi chú: {request.note}
              </p>
            ) : null}
          </div>
          {request.status === "rejected" ? (
            <p className="max-w-prose wrap-anywhere whitespace-pre-line">
              Shop không nhận yêu cầu này
              {request.rejection ? `: ${request.rejection}` : "."}
            </p>
          ) : (
            <p>{progress(request)}</p>
          )}
          {request.instructions ? (
            <p className="max-w-prose wrap-anywhere whitespace-pre-line">
              Cách gửi: {request.instructions}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
