"use client";

import { LogOut } from "lucide-react";

import { SubmitButton } from "@/components/ui/submit-button";
import { logoutAction } from "@/lib/actions/auth";

/** Sign-out as a form, so it works before hydration too. */
export function LogoutButton({ className }: { className?: string }) {
  return (
    <form action={logoutAction} className={className}>
      <SubmitButton
        variant="secondary"
        leadingIcon={<LogOut aria-hidden />}
        loadingLabel="Đang đăng xuất"
      >
        Đăng xuất
      </SubmitButton>
    </form>
  );
}
