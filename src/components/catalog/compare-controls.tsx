"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useHydrated } from "@/components/theme/use-hydrated";
import { MAX_COMPARE } from "@/lib/domain/compare";
import { COMPARE_KEY } from "@/lib/ui/stored-list";

import { ProductGridSkeleton } from "./product-grid";
import { readStoredIds, useStoredIds, writeStoredIds } from "./use-stored-list";

export const compareHref = (ids: ReadonlyArray<number>) =>
  ids.length > 0 ? `/compare?ids=${ids.join(",")}` : "/compare";

/**
 * `/compare` without `?ids=`: continues with the list kept in this browser,
 * or explains how to start one.
 */
export function CompareFromStorage() {
  const router = useRouter();
  const hydrated = useHydrated();
  const ids = useStoredIds(COMPARE_KEY, MAX_COMPARE);
  const href = compareHref(ids);

  useEffect(() => {
    if (href !== "/compare") router.replace(href);
  }, [href, router]);

  if (!hydrated || ids.length > 0) {
    return (
      <div aria-busy="true">
        <span className="sr-only">Đang tải bảng so sánh</span>
        <ProductGridSkeleton count={3} columnCount={3} />
      </div>
    );
  }
  return (
    <EmptyState
      title="Chưa chọn sản phẩm nào để so sánh"
      description={`Bấm “So sánh” trên sản phẩm bạn quan tâm, tối đa ${MAX_COMPARE} sản phẩm.`}
      action={
        <Link href="/c/ban-phim" className={buttonClasses()}>
          Chọn bàn phím
        </Link>
      }
    />
  );
}

/** Takes a product out of the table and out of the stored list. */
export function CompareRemove({
  productId,
  productName,
  remaining,
}: {
  productId: number;
  productName: string;
  /** Ids of the other products in the table. */
  remaining: number[];
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={`Bỏ ${productName} khỏi bảng so sánh`}
      title="Bỏ khỏi bảng so sánh"
      onClick={() => {
        writeStoredIds(
          COMPARE_KEY,
          readStoredIds(COMPARE_KEY, MAX_COMPARE).filter(
            (id) => id !== productId,
          ),
        );
        router.replace(compareHref(remaining), { scroll: false });
      }}
      className="absolute top-2 right-2 z-10 inline-flex size-8 items-center justify-center rounded-xs border border-photo-ink bg-photo text-photo-ink hover:bg-photo-ink hover:text-photo"
    >
      <X aria-hidden className="size-4" />
    </button>
  );
}
