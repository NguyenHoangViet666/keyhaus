import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  loginSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import {
  emailSchema,
  fieldErrorsOf,
  fullNameSchema,
  newPasswordSchema,
  optionalVnPhoneSchema,
  vnPhoneSchema,
} from "@/lib/validation/common";

const firstMessage = (result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => result.error?.issues[0]?.message;

describe("emailSchema", () => {
  it("trims and lowercases (users.email is stored lowercase, PLAN 5.1)", () => {
    expect(emailSchema.parse("  Khach@KeyHaus.Local ")).toBe(
      "khach@keyhaus.local",
    );
  });

  it("explains what is wrong in Vietnamese", () => {
    expect(firstMessage(emailSchema.safeParse(""))).toBe("Nhập email");
    expect(firstMessage(emailSchema.safeParse(undefined))).toBe("Nhập email");
    expect(firstMessage(emailSchema.safeParse("khach"))).toMatch(
      /^Email chưa đúng định dạng/,
    );
    expect(
      emailSchema.safeParse(`${"a".repeat(60)}@${"b".repeat(128)}.vn`).success,
    ).toBe(false);
  });
});

describe("newPasswordSchema (PLAN 7.2)", () => {
  it("accepts 8+ characters with letters and digits", () => {
    expect(newPasswordSchema.safeParse("KeyHaus@123").success).toBe(true);
    expect(newPasswordSchema.safeParse("abcdefg1").success).toBe(true);
    expect(newPasswordSchema.safeParse("mậtkhẩu9").success).toBe(true);
  });

  it("rejects short passwords", () => {
    expect(firstMessage(newPasswordSchema.safeParse("abc123"))).toBe(
      "Mật khẩu cần ít nhất 8 ký tự",
    );
    expect(firstMessage(newPasswordSchema.safeParse(""))).toBe("Nhập mật khẩu");
  });

  it("needs both letters and digits", () => {
    expect(firstMessage(newPasswordSchema.safeParse("abcdefgh"))).toBe(
      "Mật khẩu cần có cả chữ và số",
    );
    expect(firstMessage(newPasswordSchema.safeParse("12345678"))).toBe(
      "Mật khẩu cần có cả chữ và số",
    );
  });

  it("refuses more than bcrypt's 72 bytes", () => {
    expect(newPasswordSchema.safeParse(`a1${"x".repeat(70)}`).success).toBe(
      true,
    );
    expect(newPasswordSchema.safeParse(`a1${"x".repeat(71)}`).success).toBe(
      false,
    );
    // 3 bytes per character in UTF-8.
    expect(newPasswordSchema.safeParse(`1${"ạ".repeat(24)}`).success).toBe(
      false,
    );
  });
});

describe("fullNameSchema", () => {
  it("collapses whitespace", () => {
    expect(fullNameSchema.parse("  Nguyễn   Văn  An ")).toBe("Nguyễn Văn An");
  });
  it("needs 2-120 characters", () => {
    expect(firstMessage(fullNameSchema.safeParse("   "))).toBe(
      "Nhập họ và tên",
    );
    expect(firstMessage(fullNameSchema.safeParse("A"))).toBe(
      "Họ và tên quá ngắn",
    );
    expect(fullNameSchema.safeParse("A".repeat(121)).success).toBe(false);
  });
});

describe("vnPhoneSchema", () => {
  it("normalises to the domestic 0xxxxxxxxx form", () => {
    expect(vnPhoneSchema.parse("0912 345 678")).toBe("0912345678");
    expect(vnPhoneSchema.parse("+84 912.345.678")).toBe("0912345678");
    expect(vnPhoneSchema.parse("84912345678")).toBe("0912345678");
    expect(vnPhoneSchema.parse("024-3826-1234")).toBe("02438261234");
  });

  it("rejects numbers that are not Vietnamese", () => {
    for (const value of [
      "12345",
      "0112345678",
      "09123456789",
      "abc",
      "0612345678",
    ]) {
      expect(vnPhoneSchema.safeParse(value).success).toBe(false);
    }
    expect(firstMessage(vnPhoneSchema.safeParse("12345"))).toMatch(
      /^Số điện thoại chưa đúng/,
    );
  });

  it("optional variant maps blank to null", () => {
    expect(optionalVnPhoneSchema.parse("")).toBeNull();
    expect(optionalVnPhoneSchema.parse("   ")).toBeNull();
    expect(optionalVnPhoneSchema.parse(undefined)).toBeNull();
    expect(optionalVnPhoneSchema.parse("0987654321")).toBe("0987654321");
    expect(optionalVnPhoneSchema.safeParse("123").success).toBe(false);
  });
});

describe("form schemas", () => {
  it("register keeps an optional bounded next", () => {
    const parsed = registerSchema.parse({
      fullName: "Khách Mới",
      email: "Moi@Example.com",
      password: "abc12345",
      next: "/checkout",
    });
    expect(parsed).toEqual({
      fullName: "Khách Mới",
      email: "moi@example.com",
      password: "abc12345",
      next: "/checkout",
    });
    expect(
      registerSchema.parse({
        fullName: "Khách Mới",
        email: "moi@example.com",
        password: "abc12345",
        next: "x".repeat(600),
      }).next,
    ).toBeUndefined();
  });

  it("login does not apply the new-password rule", () => {
    expect(
      loginSchema.safeParse({ email: "a@b.vn", password: "short" }).success,
    ).toBe(true);
    expect(
      firstMessage(loginSchema.safeParse({ email: "a@b.vn", password: "" })),
    ).toBe("Nhập mật khẩu");
  });

  it("reset needs a well-formed token", () => {
    const token = "A".repeat(43);
    expect(
      resetPasswordSchema.safeParse({ token, password: "abc12345" }).success,
    ).toBe(true);
    const bad = resetPasswordSchema.safeParse({
      token: "short",
      password: "abc12345",
    });
    expect(bad.success).toBe(false);
    expect(fieldErrorsOf(bad.error!)).toEqual({
      token: ["Liên kết không hợp lệ"],
    });
  });

  it("change password refuses reusing the current one", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "abc12345",
      newPassword: "abc12345",
    });
    expect(result.success).toBe(false);
    expect(fieldErrorsOf(result.error!)).toEqual({
      newPassword: ["Mật khẩu mới phải khác mật khẩu hiện tại"],
    });
  });

  it("profile accepts a blank phone", () => {
    expect(profileSchema.parse({ fullName: "Khách", phone: "" })).toEqual({
      fullName: "Khách",
      phone: null,
    });
  });
});

describe("fieldErrorsOf", () => {
  it("groups messages by field", () => {
    const result = registerSchema.safeParse({
      fullName: "",
      email: "x",
      password: "1",
    });
    const errors = fieldErrorsOf(result.error!);
    expect(Object.keys(errors).sort()).toEqual([
      "email",
      "fullName",
      "password",
    ]);
    expect(errors.fullName?.[0]).toBe("Nhập họ và tên");
  });
});
