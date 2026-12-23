"use client";

import { useRouter } from "next/navigation";

import { deleteProductAction } from "@/lib/actions/admin/products";

import { ActionDialog } from "./action-dialog";

/** Deleting leads back to the list: the page itself is gone afterwards. */
export function DeleteProduct({
  id,
  name,
  keptBecause,
}: {
  id: number;
  name: string;
  keptBecause: string | null;
}) {
  const router = useRouter();
  if (keptBecause) {
    return (
      <p className="text-sm text-ink-2">
        {keptBecause} nên không xóa được. Đổi trạng thái sang Ngừng bán để ẩn
        khỏi cửa hàng.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-2">
        Xóa hẳn cả biến thể, ảnh và lịch sử kho của sản phẩm này.
      </p>
      <ActionDialog
        trigger="Xóa sản phẩm"
        title={`Xóa ${name}?`}
        description="Không khôi phục lại được."
        action={deleteProductAction}
        hidden={{ id }}
        submitLabel="Xóa sản phẩm"
        danger
        onSaved={() => router.replace("/admin/products")}
      />
    </div>
  );
}
