import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export type AlertTone = "info" | "ok" | "danger";

const tones: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: { box: "border-ink", icon: <Info aria-hidden /> },
  ok: { box: "border-ok text-ok-text", icon: <CircleCheck aria-hidden /> },
  danger: {
    box: "border-danger text-danger-text",
    icon: <CircleAlert aria-hidden />,
  },
};

/**
 * Inline message above or inside a form: "Đã lưu hồ sơ", "Email hoặc mật
 * khẩu không đúng". Errors are announced at once (`role="alert"`), others
 * politely (`role="status"`). Ruled box, no fill, no shadow (PLAN 10.2).
 */
export function Alert({
  tone = "info",
  title,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  tone?: AlertTone;
  title?: ReactNode;
}) {
  const look = tones[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-xs border border-l-4 bg-paper px-4 py-3 text-sm leading-6 [&_svg]:mt-1 [&_svg]:size-4 [&_svg]:shrink-0",
        look.box,
        className,
      )}
      {...props}
    >
      {look.icon}
      <div className="min-w-0 text-ink">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}
