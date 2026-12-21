import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Đổi mật khẩu",
};

export default function PasswordPage() {
  return (
    <>
      <AccountHeading
        title="Đổi mật khẩu"
        description="Đổi xong, các thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất. Thiết bị này vẫn giữ đăng nhập."
      />
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <PasswordSection />
      </Suspense>
    </>
  );
}

async function PasswordSection() {
  await requireUser("/account/password");
  return <ChangePasswordForm />;
}
