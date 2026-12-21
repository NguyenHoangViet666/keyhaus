import { formatDateTimeVN } from "../domain/datetime";
import { renderEmail, type RenderedEmail } from "./layout";

/** Subject + HTML + text for each transactional mail. Pure. */
export type EmailTemplate = RenderedEmail & { subject: string };

export function passwordResetEmail(input: {
  fullName: string;
  resetUrl: string;
  expiresAt: Date;
}): EmailTemplate {
  const rendered = renderEmail({
    preheader: "Liên kết đặt lại mật khẩu, dùng được trong 30 phút.",
    heading: "Đặt lại mật khẩu",
    paragraphs: [
      `Chào ${input.fullName},`,
      "KeyHaus nhận được yêu cầu đặt lại mật khẩu cho tài khoản dùng email này. Bấm nút bên dưới để chọn mật khẩu mới.",
      `Liên kết dùng được một lần, đến ${formatDateTimeVN(input.expiresAt)} (giờ Việt Nam). Sau khi đổi, mọi thiết bị đang đăng nhập sẽ bị đăng xuất.`,
    ],
    action: { label: "Đặt mật khẩu mới", url: input.resetUrl },
    footnotes: [
      "Nếu bạn không yêu cầu, cứ bỏ qua thư này: mật khẩu hiện tại vẫn giữ nguyên.",
    ],
  });
  return { subject: "Đặt lại mật khẩu KeyHaus", ...rendered };
}
