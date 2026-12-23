"use client";

import { useRouter } from "next/navigation";

import { deleteFlashSaleAction } from "@/lib/actions/admin/marketing";

import { ActionDialog } from "./action-dialog";

/** Leads back to the list: the page itself is gone afterwards. */
export function DeleteFlashSale({ id, name }: { id: number; name: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-2">
        Chưa có đơn nào mua giá này nên xóa được.
      </p>
      <ActionDialog
        trigger="Xóa flash sale"
        title={`Xóa ${name}?`}
        description="Không khôi phục lại được."
        action={deleteFlashSaleAction}
        hidden={{ id }}
        submitLabel="Xóa flash sale"
        danger
        onSaved={() => router.replace("/admin/flash-sales")}
      />
    </div>
  );
}
