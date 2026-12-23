"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Rating } from "@/components/ui/rating";
import { cn } from "@/lib/cn";
import type { ReviewDTO, ReviewPageDTO } from "@/lib/data/catalog-types";
import { formatDateVN } from "@/lib/domain/datetime";

const STARS = [5, 4, 3, 2, 1] as const;

type Props = {
  productId: number;
  ratingAvg: number;
  initial: ReviewPageDTO;
};

/**
 * Published reviews with a star filter and pages (PLAN 8.1). The first page
 * comes with the HTML; the rest is fetched, so filtering does not reload the
 * product page or lose the chosen variant.
 *
 * When the server sends other reviews than before (the visitor has just
 * written one) the list starts again from them.
 */
export function ProductReviews(props: Props) {
  return <Reviews key={JSON.stringify(props.initial)} {...props} />;
}

function Reviews({ productId, ratingAvg, initial }: Props) {
  const [data, setData] = useState(initial);
  const [stars, setStars] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const request = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const all = data.perStar.reduce((sum, count) => sum + count, 0);

  const load = async (nextStars: number | null, page: number) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStars(nextStars);
    setStatus("loading");
    const query = new URLSearchParams({ page: String(page) });
    if (nextStars !== null) query.set("stars", String(nextStars));
    try {
      const response = await fetch(
        `/api/products/${productId}/reviews?${query}`,
        { signal: controller.signal },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setData((await response.json()) as ReviewPageDTO);
      setStatus("idle");
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    }
  };

  const goToPage = (page: number) => {
    listRef.current?.focus({ preventScroll: true });
    listRef.current?.scrollIntoView({ block: "nearest" });
    void load(stars, page);
  };

  if (all === 0) {
    return (
      <p className="text-base leading-7 text-ink-2">
        Chưa có đánh giá nào. Người đã nhận hàng mới viết được đánh giá.
      </p>
    );
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="font-mono text-4xl leading-none font-semibold tabular"
          >
            {ratingAvg.toLocaleString("vi-VN", { minimumFractionDigits: 1 })}
          </span>
          <Rating value={ratingAvg} count={all} size="md" />
        </div>
        <ul aria-label="Lọc theo số sao" className="flex flex-col">
          {STARS.map((star) => {
            const count = data.perStar[star - 1] ?? 0;
            const active = stars === star;
            return (
              <li key={star}>
                <button
                  type="button"
                  aria-pressed={active}
                  disabled={count === 0}
                  onClick={() => load(active ? null : star, 1)}
                  className={cn(
                    "grid w-full grid-cols-[3.25rem_1fr_2rem] items-center gap-2 border-b border-rule py-2 text-left text-sm not-disabled:hover:bg-paper-2 disabled:cursor-not-allowed disabled:text-ink-2",
                    active && "bg-paper-2 font-semibold",
                  )}
                >
                  <span>{star} sao</span>
                  <span aria-hidden className="h-1.5 border border-ink">
                    <span
                      className="block h-full bg-ink"
                      style={{ width: `${(count / all) * 100}%` }}
                    />
                  </span>
                  <span className="text-right font-mono text-xs tabular">
                    {count}
                    <span className="sr-only"> đánh giá</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {stars !== null ? (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => load(null, 1)}
          >
            Xem tất cả đánh giá
          </Button>
        ) : null}
      </div>

      <div
        ref={listRef}
        tabIndex={-1}
        aria-busy={status === "loading"}
        aria-label="Danh sách đánh giá"
        role="region"
        className={cn(
          "flex min-w-0 scroll-mt-32 flex-col transition-opacity duration-150 focus:outline-none",
          status === "loading" && "opacity-50",
        )}
      >
        {status === "error" ? (
          <Alert tone="danger" className="mb-4">
            Không tải được đánh giá. Kiểm tra mạng rồi bấm lại.
          </Alert>
        ) : null}
        <ul className="border-t border-rule">
          {data.items.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
        </ul>
        {data.totalPages > 1 ? (
          <nav
            aria-label="Các trang đánh giá"
            className="mt-4 flex items-center gap-2"
          >
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page <= 1}
              onClick={() => goToPage(data.page - 1)}
              leadingIcon={<ChevronLeft aria-hidden />}
            >
              Trước
            </Button>
            <span className="px-2 font-mono text-sm tabular">
              {data.page}/{data.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page >= data.totalPages}
              onClick={() => goToPage(data.page + 1)}
            >
              Sau
              <ChevronRight aria-hidden />
            </Button>
          </nav>
        ) : null}
      </div>
    </div>
  );
}

function ReviewItem({ review }: { review: ReviewDTO }) {
  return (
    <li className="flex flex-col gap-2 border-b border-rule py-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Rating value={review.rating} />
        <span className="text-sm font-medium">{review.author}</span>
        <span className="font-mono text-xs text-ink-2 tabular">
          {formatDateVN(new Date(review.createdAt))}
        </span>
      </div>
      <h3 className="text-base leading-6 font-semibold tracking-normal wrap-anywhere">
        {review.title}
      </h3>
      <p className="max-w-prose text-sm leading-6 wrap-anywhere whitespace-pre-line">
        {review.body}
      </p>
      {review.adminReply ? (
        <div className="mt-1 max-w-prose border-l-2 border-ink pl-4 text-sm leading-6">
          <p className="font-semibold">KeyHaus trả lời</p>
          <p className="whitespace-pre-line">{review.adminReply}</p>
        </div>
      ) : null}
    </li>
  );
}
