import { saveFlashSaleAction } from "@/lib/actions/admin/marketing";
import { toVnInput } from "@/lib/domain/datetime";

import { ActionDialog } from "./action-dialog";

/** Name and window of a flash sale, new or existing. */
export function FlashSaleDialog({
  sale,
}: {
  sale?: { id: number; name: string; startsAt: number; endsAt: number };
}) {
  const inputTime = (at: number | undefined) =>
    at === undefined ? "" : toVnInput(new Date(at));
  return (
    <ActionDialog
      trigger={sale ? "Sửa tên và giờ" : "Tạo flash sale"}
      variant={sale ? "secondary" : "primary"}
      size="md"
      title={sale ? "Sửa flash sale" : "Tạo flash sale"}
      description="Hai flash sale đang bật không được trùng giờ."
      action={saveFlashSaleAction}
      hidden={sale ? { id: sale.id } : undefined}
      fields={[
        {
          type: "text",
          name: "name",
          label: "Tên",
          required: true,
          maxLength: 160,
          defaultValue: sale?.name,
          hint: "Khách nhìn thấy tên này.",
        },
        {
          type: "datetime",
          name: "startsAt",
          label: "Bắt đầu",
          required: true,
          half: true,
          defaultValue: inputTime(sale?.startsAt),
        },
        {
          type: "datetime",
          name: "endsAt",
          label: "Kết thúc",
          required: true,
          half: true,
          defaultValue: inputTime(sale?.endsAt),
        },
      ]}
      submitLabel={sale ? "Lưu" : "Tạo flash sale"}
    />
  );
}
