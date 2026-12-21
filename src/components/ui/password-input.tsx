"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/cn";

import { Input, type InputProps } from "./input";

/**
 * Password field with a "Hiện / Ẩn" toggle: a real button with
 * `aria-pressed`, reachable by keyboard right after the field.
 */
export function PasswordInput({
  className,
  ...props
}: Omit<InputProps, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? "text" : "password"}
        className={cn("pr-20", className)}
        autoCapitalize="none"
        spellCheck={false}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-pressed={visible}
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        className="absolute inset-y-1 right-1 inline-flex items-center gap-1.5 rounded-xs px-2 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-paper-2 hover:text-ink [&_svg]:size-4"
      >
        {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        <span aria-hidden>{visible ? "Ẩn" : "Hiện"}</span>
      </button>
    </div>
  );
}
