import { formatVnd } from "../domain/money";
import { formatPoints } from "../domain/points";
import { renderEmail } from "./layout";
import type { EmailTemplate } from "./templates";

/** Mails about a return request (PLAN 6.9). Pure. */

export type ReturnMailData = {
  code: string;
  orderCode: string;
  customerName: string;
  /** Page with the customer's return requests. */
  returnsUrl: string;
  reason: string;
  note: string | null;
  items: { productName: string; variantName: string; quantity: number }[];
};

export function returnRequestedEmail(request: ReturnMailData): EmailTemplate {
  const heading = `Đã nhận yêu cầu đổi trả ${request.code}`;
  const rendered = renderEmail({
    preheader: `Cho đơn ${request.orderCode}. Shop xem xong sẽ báo lại qua email.`,
    heading,
    paragraphs: [
      `Chào ${request.customerName},`,
      `KeyHaus đã nhận yêu cầu đổi trả cho đơn ${request.orderCode}. Shop xem xong sẽ báo lại qua email. Trước lúc đó bạn cứ giữ hàng, chưa cần gửi về.`,
      ...request.items.map(
        (item) => `${item.quantity} × ${item.productName}, ${item.variantName}`,
      ),
      `Lý do: ${request.reason}.`,
      ...(request.note ? [`Ghi chú: ${request.note}`] : []),
    ],
    action: { label: "Xem yêu cầu", url: request.returnsUrl },
  });
  return { subject: heading, ...rendered };
}

const goodsOf = (request: ReturnMailData): string[] =>
  request.items.map(
    (item) => `${item.quantity} × ${item.productName}, ${item.variantName}`,
  );

const seeRequest = (request: ReturnMailData) => ({
  label: "Xem yêu cầu",
  url: request.returnsUrl,
});

export function returnApprovedEmail(
  request: ReturnMailData,
  instructions: string | null,
): EmailTemplate {
  const heading = `Yêu cầu đổi trả ${request.code} đã được duyệt`;
  const rendered = renderEmail({
    preheader: "Bạn có thể gửi hàng về cho shop.",
    heading,
    paragraphs: [
      `Chào ${request.customerName},`,
      `KeyHaus đồng ý nhận lại hàng của đơn ${request.orderCode}. Bạn đóng gói hàng kèm đủ phụ kiện và ghi mã ${request.code} lên kiện.`,
      ...goodsOf(request),
      ...(instructions ? [instructions] : []),
    ],
    action: seeRequest(request),
  });
  return { subject: heading, ...rendered };
}

export function returnRejectedEmail(
  request: ReturnMailData,
  reason: string,
): EmailTemplate {
  const heading = `Yêu cầu đổi trả ${request.code} không được chấp nhận`;
  const rendered = renderEmail({
    preheader: reason.slice(0, 120),
    heading,
    paragraphs: [
      `Chào ${request.customerName},`,
      `KeyHaus đã xem yêu cầu đổi trả cho đơn ${request.orderCode} và chưa thể nhận lại hàng.`,
      `Lý do: ${reason}`,
      "Nếu còn trong hạn đổi trả, bạn có thể gửi yêu cầu mới với mô tả rõ hơn.",
    ],
    action: seeRequest(request),
  });
  return { subject: heading, ...rendered };
}

export function returnReceivedEmail(request: ReturnMailData): EmailTemplate {
  const heading = `Shop đã nhận hàng trả ${request.code}`;
  const rendered = renderEmail({
    preheader: "Bước tiếp theo là hoàn tiền.",
    heading,
    paragraphs: [
      `Chào ${request.customerName},`,
      `KeyHaus đã nhận lại hàng của đơn ${request.orderCode}:`,
      ...goodsOf(request),
      "Shop sẽ hoàn tiền và báo lại số tiền qua email.",
    ],
    action: seeRequest(request),
  });
  return { subject: heading, ...rendered };
}

export function returnRefundedEmail(
  request: ReturnMailData,
  refund: { amount: number; pointsTaken: number },
): EmailTemplate {
  const heading = `Đã hoàn ${formatVnd(refund.amount)} cho yêu cầu ${request.code}`;
  const rendered = renderEmail({
    preheader: `Cho đơn ${request.orderCode}.`,
    heading,
    paragraphs: [
      `Chào ${request.customerName},`,
      `KeyHaus đã hoàn ${formatVnd(refund.amount)} cho hàng bạn trả của đơn ${request.orderCode}.`,
      ...(refund.pointsTaken > 0
        ? [
            `Số điểm đã tích cho phần hàng này được thu hồi: ${formatPoints(refund.pointsTaken)}.`,
          ]
        : []),
    ],
    action: seeRequest(request),
  });
  return { subject: heading, ...rendered };
}

/**
 * The goods are back and there is no money to return: earlier requests got
 * all of it (`refunded`), or coupon and points had paid for these goods.
 */
export function returnClosedEmail(
  request: ReturnMailData,
  { refunded }: { refunded: number | null },
): EmailTemplate {
  const heading = `Đã xử lý xong yêu cầu đổi trả ${request.code}`;
  const rendered = renderEmail({
    preheader: `Cho đơn ${request.orderCode}.`,
    heading,
    paragraphs: [
      `Chào ${request.customerName},`,
      `KeyHaus đã nhận hàng bạn trả của đơn ${request.orderCode}.`,
      refunded === null
        ? "Phần hàng này đã được giảm hết bằng mã hoặc điểm nên không có khoản nào phải hoàn."
        : `Đơn này đã được hoàn đủ ${formatVnd(refunded)} trước đó nên lần này không có khoản hoàn thêm.`,
    ],
    action: seeRequest(request),
  });
  return { subject: heading, ...rendered };
}
