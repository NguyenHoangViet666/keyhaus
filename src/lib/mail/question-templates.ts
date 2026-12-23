import { renderEmail } from "./layout";
import type { EmailTemplate } from "./templates";

/** The shop answered a question about a product (PLAN 6.9). Pure. */
export function questionAnsweredEmail(data: {
  customerName: string;
  productName: string;
  question: string;
  answer: string;
  /** null: the product is no longer on sale and has no page. */
  productUrl: string | null;
}): EmailTemplate {
  const heading = `KeyHaus đã trả lời câu hỏi về ${data.productName}`;
  const rendered = renderEmail({
    preheader: data.answer.split("\n")[0]?.slice(0, 120) ?? "",
    heading,
    paragraphs: [
      `Chào ${data.customerName},`,
      `Bạn hỏi: ${data.question}`,
      ...data.answer.split(/\n+/).filter((line) => line.trim() !== ""),
    ],
    ...(data.productUrl
      ? { action: { label: "Xem trang sản phẩm", url: data.productUrl } }
      : {}),
    footnotes: ["Câu hỏi và câu trả lời hiện công khai ở trang sản phẩm."],
  });
  return { subject: heading, ...rendered };
}
