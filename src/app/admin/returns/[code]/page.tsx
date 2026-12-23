import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  ActionDialog,
  type ActionDialogProps,
} from "@/components/admin/action-dialog";
import {
  AdminHeading,
  AdminPage,
  AdminPanel,
} from "@/components/admin/admin-heading";
import { AdminSkeleton } from "@/components/admin/admin-skeleton";
import { MissingRecord } from "@/components/admin/missing-record";
import { ReturnStatusBadge } from "@/components/after-sales/return-status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { moveReturnAction } from "@/lib/actions/admin/orders";
import { requireRole } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import { getAdminReturn, type AdminReturnDTO } from "@/lib/data/admin/returns";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import type { ReturnStatus } from "@/lib/domain/enums";
import { formatVnd } from "@/lib/domain/money";
import {
  REJECTION_MAX,
  RETURN_REASON_LABELS,
  RETURN_TRANSITIONS,
} from "@/lib/domain/returns";

export const metadata: Metadata = {
  title: "Chi tiết đổi trả",
};

export default function ReturnPage(props: PageProps<"/admin/returns/[code]">) {
  return (
    <Suspense fallback={<AdminSkeleton shape="detail" />}>
      <Return {...props} />
    </Suspense>
  );
}

async function Return({ params }: PageProps<"/admin/returns/[code]">) {
  await requireRole(STAFF_ROLES, "/admin/returns");
  const request = await getAdminReturn((await params).code);
  if (!request) {
    return (
      <MissingRecord
        title="Không có yêu cầu đổi trả này"
        back={{ href: "/admin/returns", label: "Danh sách đổi trả" }}
      />
    );
  }
  const { order, customer } = request;

  return (
    <AdminPage>
      <AdminHeading
        crumbs={[{ label: "Đổi trả", href: "/admin/returns" }]}
        title={request.code}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ReturnStatusBadge status={request.status} />
            <span>Gửi lúc {formatDateTimeVN(new Date(request.createdAt))}</span>
          </span>
        }
      />

      <AdminPanel title="Bước tiếp theo">
        <ReturnSteps request={request} />
      </AdminPanel>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <AdminPanel title="Hàng khách muốn trả">
          <Table label="Hàng khách muốn trả">
            <TableHead>
              <TableRow>
                <TableHeaderCell>Sản phẩm</TableHeaderCell>
                <TableHeaderCell numeric>Đơn giá</TableHeaderCell>
                <TableHeaderCell numeric>SL trả</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {request.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="min-w-56">
                    <p className="font-medium">{item.productName}</p>
                    <p className="text-xs text-ink-2">
                      {item.variantName},{" "}
                      <span className="font-mono">{item.sku}</span>
                    </p>
                  </TableCell>
                  <TableCell numeric>{formatVnd(item.unitPrice)}</TableCell>
                  <TableCell numeric>{item.quantity}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="mt-4 text-sm leading-6">
            <p className="font-medium">
              {RETURN_REASON_LABELS[request.reason]}
            </p>
            <p className="break-words whitespace-pre-line text-ink-2">
              {request.note ?? "Khách không ghi chú thêm."}
            </p>
          </div>
        </AdminPanel>

        <AdminPanel title="Thông tin">
          <dl className="flex flex-col gap-3 text-sm leading-6 [&_dt]:text-xs [&_dt]:text-ink-2">
            <div>
              <dt>Đơn hàng</dt>
              <dd>
                <Link
                  href={`/admin/orders/${order.code}`}
                  className="inline-block py-0.5 font-mono underline underline-offset-4"
                >
                  {order.code}
                </Link>
                , tổng {formatVnd(order.total)}
                {order.deliveredAt !== null
                  ? `, giao lúc ${formatDateTimeVN(new Date(order.deliveredAt))}`
                  : ""}
              </dd>
            </div>
            <div>
              <dt>Khách hàng</dt>
              <dd>
                {customer.fullName},{" "}
                <span className="font-mono">{customer.phone}</span>
                <br />
                <span className="break-all">{customer.email}</span>
              </dd>
            </div>
            {request.adminNote ? (
              <div>
                <dt>
                  {request.status === "rejected"
                    ? "Lý do từ chối, khách đọc được"
                    : "Hướng dẫn đã gửi khách"}
                </dt>
                <dd className="break-words whitespace-pre-line">
                  {request.adminNote}
                </dd>
              </div>
            ) : null}
            {request.refundAmount !== null ? (
              <div>
                <dt>Đã hoàn</dt>
                <dd className="font-mono">{formatVnd(request.refundAmount)}</dd>
              </div>
            ) : null}
            {request.resolvedAt !== null ? (
              <div>
                <dt>Xử lý xong</dt>
                <dd>
                  {formatDateTimeVN(new Date(request.resolvedAt))}
                  {request.resolvedBy ? `, ${request.resolvedBy}` : ""}
                </dd>
              </div>
            ) : null}
          </dl>
        </AdminPanel>
      </div>
    </AdminPage>
  );
}

function ReturnSteps({ request }: { request: AdminReturnDTO }) {
  const steps = RETURN_TRANSITIONS[request.status];
  if (steps.length === 0) {
    return <p className="text-sm text-ink-2">Yêu cầu đã xử lý xong.</p>;
  }
  const { refund } = request;
  const dialogs: Partial<
    Record<
      ReturnStatus,
      Pick<
        ActionDialogProps,
        "trigger" | "title" | "description" | "fields" | "danger" | "hidden"
      >
    >
  > = {
    approved: {
      trigger: "Duyệt yêu cầu",
      title: "Duyệt yêu cầu đổi trả?",
      description: "Khách nhận email báo shop đồng ý nhận lại hàng.",
      fields: [
        {
          type: "textarea",
          name: "note",
          label: "Hướng dẫn gửi hàng",
          hint: "Địa chỉ nhận, ai trả phí gửi. Gửi kèm trong email cho khách.",
          maxLength: 1000,
        },
      ],
    },
    rejected: {
      trigger: "Từ chối",
      title: "Từ chối yêu cầu đổi trả?",
      description:
        "Không đổi lại được. Khách có thể gửi yêu cầu mới nếu còn hạn.",
      danger: true,
      fields: [
        {
          type: "textarea",
          name: "reason",
          label: "Lý do từ chối",
          hint: "Khách đọc được lý do này trong email và trang đổi trả.",
          required: true,
          maxLength: REJECTION_MAX,
        },
      ],
    },
    received: {
      trigger: "Đã nhận hàng",
      title: "Shop đã nhận lại hàng?",
      description:
        "Số lượng trả được cộng lại vào tồn kho. Hàng hỏng thì trừ lại ở trang Kho.",
    },
    refunded:
      refund.limit === 0
        ? {
            trigger: "Đóng yêu cầu",
            title: "Đóng yêu cầu, không hoàn thêm tiền?",
            description:
              refund.before > 0
                ? `Đơn này đã được hoàn đủ ${formatVnd(refund.before)} trước đó. Khách nhận email báo yêu cầu đã xử lý xong.`
                : "Khách không trả tiền cho đơn này. Khách nhận email báo yêu cầu đã xử lý xong.",
            hidden: { amount: 0 },
          }
        : {
            trigger: "Hoàn tiền",
            title: "Đã hoàn tiền cho khách?",
            description:
              "Chỉ bấm khi đã chuyển tiền xong. Điểm khách đã tích được thu hồi theo tỉ lệ tiền hoàn.",
            fields: [
              {
                type: "number",
                name: "amount",
                label: "Số tiền hoàn (đồng)",
                required: true,
                defaultValue: String(refund.proposed),
                hint: `Gợi ý theo giá khách đã trả cho phần hàng này. Tối đa ${formatVnd(refund.limit)}${
                  refund.before > 0
                    ? `, đơn đã được hoàn ${formatVnd(refund.before)} trước đó`
                    : ""
                }.`,
              },
            ],
          },
  };
  return (
    <div className="flex flex-wrap gap-2">
      {steps.map((to) => {
        const dialog = dialogs[to];
        return dialog ? (
          <ActionDialog
            key={to}
            {...dialog}
            variant={dialog.danger ? "ghost" : "primary"}
            size="md"
            action={moveReturnAction}
            hidden={{ code: request.code, to, ...dialog.hidden }}
            submitLabel={dialog.trigger}
          />
        ) : null;
      })}
    </div>
  );
}
