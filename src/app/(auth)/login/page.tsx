import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthPanel, FactList } from "@/components/auth/auth-panel";
import { LoginForm } from "@/components/auth/login-form";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/dal";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth/safe-redirect";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Đăng nhập",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthPanel
      eyebrow="Tài khoản KeyHaus"
      title="Đăng nhập"
      description="Dùng email và mật khẩu bạn đã đăng ký."
      aside={
        <FactList
          title="Có tài khoản thì"
          facts={[
            "Đặt hàng, theo dõi trạng thái và mã vận đơn.",
            "Tích 1 điểm cho mỗi 10.000₫ khi đơn giao thành công, 1 điểm = 100₫ cho lần mua sau.",
            "Lưu sổ địa chỉ, mua lại đơn cũ bằng một lần bấm.",
            "Gửi yêu cầu đổi trả trong 7 ngày kể từ khi nhận hàng.",
          ]}
        />
      }
    >
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <LoginPanel searchParams={searchParams} />
      </Suspense>
    </AuthPanel>
  );
}

/** Reads `?next=` and the session, so it streams in behind <Suspense>. */
async function LoginPanel({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const params = await searchParams;
  const next = safeNextPath(firstParam(params.next));
  // Already signed in: go straight to where the visitor was heading.
  if (await getCurrentUser()) redirect(next);

  const justReset = firstParam(params.reset) === "1";
  const registerHref =
    next === DEFAULT_AFTER_LOGIN
      ? "/register"
      : `/register?next=${encodeURIComponent(next)}`;

  return (
    <div className="flex flex-col gap-6">
      {justReset ? (
        <Alert tone="ok" title="Đã đặt mật khẩu mới">
          Đăng nhập bằng mật khẩu vừa đặt. Các thiết bị khác đã được đăng xuất.
        </Alert>
      ) : null}
      <LoginForm next={next} />
      <div className="flex flex-col gap-3 border-t border-rule pt-6">
        <p className="text-sm text-ink-2">Chưa có tài khoản?</p>
        <Link
          href={registerHref}
          className={buttonClasses({ variant: "secondary", fullWidth: true })}
        >
          Tạo tài khoản mới
        </Link>
      </div>
    </div>
  );
}
