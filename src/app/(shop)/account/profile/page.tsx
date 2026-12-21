import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { ProfileForm } from "@/components/account/profile-form";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Hồ sơ",
};

export default function ProfilePage() {
  return (
    <>
      <AccountHeading
        title="Hồ sơ"
        description="Tên và số điện thoại dùng làm mặc định khi bạn thêm địa chỉ giao hàng."
      />
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <ProfileSection />
      </Suspense>
    </>
  );
}

async function ProfileSection() {
  const user = await requireUser("/account/profile");
  return (
    <ProfileForm
      profile={{
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
      }}
    />
  );
}
