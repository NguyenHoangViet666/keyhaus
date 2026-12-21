import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { AuthPanel } from "@/components/auth/auth-panel";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { isPasswordResetTokenUsable } from "@/lib/auth/service";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Đặt mật khẩu mới",
  // The URL carries the reset token: never leak it through Referer.
  referrer: "no-referrer",
};

export default function ResetPasswordPage({
  searchParams,
}: PageProps<"/reset-password">) {
  return (
    <AuthPanel
      eyebrow="Tài khoản KeyHaus"
      title="Đặt mật khẩu mới"
      description="Chọn mật khẩu mới cho tài khoản. Sau khi lưu, bạn đăng nhập lại bằng mật khẩu này."
    >
      <Suspense fallback={<FormSkeleton fields={1} />}>
        <ResetPanel searchParams={searchParams} />
      </Suspense>
    </AuthPanel>
  );
}

async function ResetPanel({
  searchParams,
}: {
  searchParams: PageProps<"/reset-password">["searchParams"];
}) {
  const token = firstParam((await searchParams).token);
  // Token expiry reads the clock: never part of a prerender.
  await io();
  if (!(await isPasswordResetTokenUsable(token))) {
    return (
      <div className="flex flex-col gap-6">
        <Alert tone="danger" title="Liên kết không dùng được nữa">
          Liên kết đặt lại mật khẩu đã hết hạn, đã được dùng, hoặc bị chép
          thiếu. Mỗi liên kết chỉ dùng được một lần trong 30 phút.
        </Alert>
        <Link
          href="/forgot-password"
          className={buttonClasses({ size: "lg", fullWidth: true })}
        >
          Gửi liên kết mới
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} />;
}
