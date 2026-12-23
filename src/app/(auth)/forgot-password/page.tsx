import type { Metadata } from "next";
import Link from "next/link";

import { AuthPanel, FactList } from "@/components/auth/auth-panel";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Quên mật khẩu",
};

export default function ForgotPasswordPage() {
  return (
    <AuthPanel
      eyebrow="Tài khoản KeyHaus"
      title="Quên mật khẩu"
      description="Nhập email đã đăng ký, KeyHaus gửi liên kết để bạn đặt mật khẩu mới."
      aside={
        <FactList
          title="Cách đặt lại"
          facts={[
            "Liên kết trong thư dùng được 30 phút và chỉ một lần.",
            "Mỗi email nhận tối đa 3 liên kết trong một giờ.",
            "Đặt mật khẩu mới xong, mọi thiết bị đang đăng nhập đều bị đăng xuất.",
          ]}
        />
      }
    >
      <div className="flex flex-col gap-6">
        <ForgotPasswordForm />
        <p className="border-t border-rule pt-6 text-sm text-ink-2">
          Nhớ ra rồi?{" "}
          <Link
            href="/login"
            className="inline-flex min-h-6 items-center font-medium text-ink underline underline-offset-4 hover:no-underline pointer-coarse:min-h-10"
          >
            Quay lại đăng nhập
          </Link>
        </p>
      </div>
    </AuthPanel>
  );
}
