import type { ReactNode } from "react";

import { Rating } from "@/components/ui/rating";
import type { OwnReviewDTO } from "@/lib/data/after-sales-types";
import { formatDateVN } from "@/lib/domain/datetime";

import { ReviewButton } from "./review-button";

/**
 * The customer's own review of a product they have received, and the button
 * to write or change it. Shown on the product page and on the order.
 */
export function OwnReview({
  product,
  review,
  title,
  empty,
}: {
  product: { id: number; name: string };
  review: OwnReviewDTO | null;
  title: ReactNode;
  /** Said when there is no review yet. */
  empty: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 text-sm leading-6 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold break-words">{title}</p>
        {review ? (
          <>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Rating value={review.rating} />
              <span className="font-mono text-xs text-ink-2 tabular">
                {formatDateVN(new Date(review.createdAt))}
              </span>
            </p>
            <p className="break-words">{review.title}</p>
            {review.hidden ? (
              <p className="text-warn-text">
                Shop đã ẩn đánh giá này khỏi trang sản phẩm.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-ink-2">{empty}</p>
        )}
      </div>
      {review && !review.editable ? null : (
        <div className="shrink-0">
          <ReviewButton product={product} review={review} />
        </div>
      )}
    </div>
  );
}
