import { renderEmail } from "./layout";
import type { EmailTemplate } from "./templates";

/** "Báo khi có hàng" from the product page (PLAN 6.7). Pure. */
export function backInStockEmail(item: {
  productName: string;
  variantName: string;
  /** Product page with this variant chosen. */
  productUrl: string;
}): EmailTemplate {
  const heading = `${item.productName} đã có hàng lại`;
  const rendered = renderEmail({
    preheader: `Phiên bản ${item.variantName} vừa được nhập thêm.`,
    heading,
    paragraphs: [
      "Chào bạn,",
      `${item.productName}, ${item.variantName} mà bạn nhờ KeyHaus báo đã có hàng trở lại. Số lượng có hạn và shop không giữ hàng trước.`,
    ],
    action: { label: "Xem sản phẩm", url: item.productUrl },
    footnotes: [
      "Bạn nhận thư này vì đã bấm Báo khi có hàng. Mỗi lần đăng ký chỉ gửi một thư.",
    ],
  });
  return { subject: heading, ...rendered };
}
