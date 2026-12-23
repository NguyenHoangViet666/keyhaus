import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthPanel, FactList } from "@/components/auth/auth-panel";
import { RegisterForm } from "@/components/auth/register-form";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { getCurrentUser } from "@/lib/auth/dal";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth/safe-redirect";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Tạo tài khoản",
};

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <AuthPanel
      eyebrow="Tài khoản KeyHaus"
      title="Tạo tài khoản"
      description="Ba ô thông tin, không cần xác minh email để mua hàng."
      aside={
        <FactList
          title="Tài khoản dùng để"
          facts={[
            "Đặt hàng COD hoặc VNPay, nhận thư xác nhận ở email này.",
            "Theo dõi đơn, mã vận đơn, hủy đơn khi shop chưa xác nhận.",
            "Tích 1 điểm cho mỗi 10.000₫ khi đơn giao thành công, 1 điểm = 100₫.",
            "Viết đánh giá và hỏi đáp về sản phẩm đã mua.",
          ]}
        />
      }
    >
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <RegisterPanel searchParams={searchParams} />
      </Suspense>
    </AuthPanel>
  );
}

async function RegisterPanel({
  searchParams,
}: {
  searchParams: PageProps<"/register">["searchParams"];
}) {
  const params = await searchParams;
  const next = safeNextPath(firstParam(params.next));
  if (await getCurrentUser()) redirect(next);

  const loginHref =
    next === DEFAULT_AFTER_LOGIN
      ? "/login"
      : `/login?next=${encodeURIComponent(next)}`;

  return (
    <div className="flex flex-col gap-6">
      <RegisterForm next={next} />
      <p className="border-t border-rule pt-6 text-sm text-ink-2">
        Đã có tài khoản?{" "}
        <Link
          href={loginHref}
          className="inline-flex min-h-6 items-center font-medium text-ink underline underline-offset-4 hover:no-underline pointer-coarse:min-h-10"
        >
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
