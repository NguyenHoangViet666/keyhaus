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
