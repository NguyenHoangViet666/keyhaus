import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  changePasswordAction,
  updateProfileAction,
} from "@/lib/actions/account";
import { loginAction } from "@/lib/actions/auth";
import { getCurrentUser } from "@/lib/auth/dal";
import { createSession, validateSessionToken } from "@/lib/auth/session";
import { SESSION_COOKIE } from "@/lib/auth/session-config";
import { hashToken } from "@/lib/auth/tokens";
import { closeDb, pool } from "@/lib/db/client";

import {
  cookieJar,
  form,
  nextCacheMock,
  redirectOf,
  resetBrowsers,
  switchBrowser,
} from "./helpers/next-request";
import { query, resetTestDatabase, scalar } from "./helpers/test-db";
import { createTestUser, TEST_PASSWORD } from "./helpers/users";

vi.mock(
  "next/headers",
  async () => (await import("./helpers/next-request")).nextHeadersMock,
);
vi.mock(
  "next/navigation",
  async () => (await import("./helpers/next-request")).nextNavigationMock,
);
vi.mock(
  "next/cache",
  async () => (await import("./helpers/next-request")).nextCacheMock,
);

// PLAN 7.1: 30-day sessions, sliding renewal under 15 days, expired or
// locked sessions refused; password change ends the other sessions.

const DAY = 86_400_000;
let userId: number;

beforeAll(async () => {
  await resetTestDatabase();
  userId = await createTestUser({
    email: "khach@keyhaus.local",
    fullName: "Trần Thị Khách",
  });
});

beforeEach(() => {
  resetBrowsers();
});

afterAll(async () => {
  await closeDb();
});

const expiresAt = async (token: string) => {
  const [row] = await query<{ expires_at: Date }>(
    "SELECT expires_at FROM sessions WHERE id = ?",
    [hashToken(token)],
  );
  return row?.expires_at ?? null;
};

describe("validateSessionToken", () => {
  it("accepts a fresh session without touching it", async () => {
    const start = new Date();
    const { token, session } = await createSession(
      userId,
      { ip: "127.0.0.1" },
      start,
    );
    const result = await validateSessionToken(
      token,
      new Date(start.getTime() + DAY),
    );
    expect(result?.renewed).toBe(false);
    expect(result?.user.email).toBe("khach@keyhaus.local");
    expect((await expiresAt(token))?.getTime()).toBe(
      session.expiresAt.getTime(),
    );
  });

  it("does not renew with 15+ days left, renews to 30 days below that", async () => {
    const start = new Date();
    const { token, session } = await createSession(userId, {}, start);
    const day15 = new Date(start.getTime() + 15 * DAY);
    expect((await validateSessionToken(token, day15))?.renewed).toBe(false);

    const day16 = new Date(start.getTime() + 16 * DAY);
    const renewed = await validateSessionToken(token, day16);
    expect(renewed?.renewed).toBe(true);
    expect(renewed?.session.expiresAt.getTime()).toBe(
      day16.getTime() + 30 * DAY,
    );
    expect((await expiresAt(token))?.getTime()).toBe(
      day16.getTime() + 30 * DAY,
    );
    expect(session.expiresAt.getTime()).toBe(start.getTime() + 30 * DAY);
  });

  it("refuses and deletes an expired session", async () => {
    const start = new Date();
    const { token } = await createSession(userId, {}, start);
    expect(
      await validateSessionToken(token, new Date(start.getTime() + 30 * DAY)),
    ).toBeNull();
    expect(await expiresAt(token)).toBeNull();
  });

  it("refuses sessions of a locked account", async () => {
    const lockedId = await createTestUser({ email: "khoa@example.com" });
    const { token } = await createSession(lockedId);
    expect(await validateSessionToken(token)).not.toBeNull();
    await pool.query("UPDATE users SET locked_at = NOW(3) WHERE id = ?", [
      lockedId,
    ]);
    expect(await validateSessionToken(token)).toBeNull();
    expect(await expiresAt(token)).toBeNull();
  });

  it("ignores unknown and malformed tokens", async () => {
    expect(await validateSessionToken("x".repeat(43))).toBeNull();
    expect(await validateSessionToken("short")).toBeNull();
    expect(await validateSessionToken("")).toBeNull();
  });
});

describe("change password (/account/password)", () => {
  it("keeps this device, signs out the others", async () => {
    switchBrowser("phone");
    await redirectOf(
      loginAction(
        null,
        form({ email: "khach@keyhaus.local", password: TEST_PASSWORD }),
      ),
    );
    const phoneToken = cookieJar().get(SESSION_COOKIE)!.value;
    switchBrowser("laptop");
    await redirectOf(
      loginAction(
        null,
        form({ email: "khach@keyhaus.local", password: TEST_PASSWORD }),
      ),
    );
    const laptopToken = cookieJar().get(SESSION_COOKIE)!.value;

    const wrong = await changePasswordAction(
      null,
      form({ currentPassword: "Sai123456", newPassword: "MoiMoi2026" }),
    );
    expect(wrong).toMatchObject({
      ok: false,
      fieldErrors: { currentPassword: ["Mật khẩu hiện tại không đúng"] },
    });

    const before = await scalar(
      "SELECT COUNT(*) FROM sessions WHERE user_id = ?",
      [userId],
    );
    const result = await changePasswordAction(
      null,
      form({ currentPassword: TEST_PASSWORD, newPassword: "MoiMoi2026" }),
    );
    expect(result).toEqual({
      ok: true,
      data: undefined,
      message: `Đã đổi mật khẩu. ${before - 1} thiết bị khác đã bị đăng xuất.`,
    });
    expect(
      await scalar("SELECT COUNT(*) FROM sessions WHERE user_id = ?", [userId]),
    ).toBe(1);
    expect(await expiresAt(laptopToken)).not.toBeNull();
    expect(await expiresAt(phoneToken)).toBeNull();
    expect((await getCurrentUser())?.email).toBe("khach@keyhaus.local");

    switchBrowser("phone");
    expect(await getCurrentUser()).toBeNull();
  });

  it("requires a signed-in user", async () => {
    switchBrowser("anonymous");
    expect(
      await redirectOf(
        changePasswordAction(
          null,
          form({ currentPassword: "MoiMoi2026", newPassword: "Khac2026x" }),
        ),
      ),
    ).toBe("/login?next=%2Faccount%2Fpassword");
  });
});

describe("profile (/account/profile)", () => {
  it("saves name and a normalised phone, then refreshes the page", async () => {
    switchBrowser("profile");
    await redirectOf(
      loginAction(
        null,
        form({ email: "khach@keyhaus.local", password: "MoiMoi2026" }),
      ),
    );
    nextCacheMock.refresh.mockClear();
    const result = await updateProfileAction(
      null,
      form({ fullName: " Trần  Thị Khách Hàng ", phone: "+84 912 345 678" }),
    );
    expect(result).toEqual({
      ok: true,
      data: undefined,
      message: "Đã lưu hồ sơ.",
    });
    expect(nextCacheMock.refresh).toHaveBeenCalledTimes(1);
    expect(await getCurrentUser()).toMatchObject({
      fullName: "Trần Thị Khách Hàng",
      phone: "0912345678",
    });

    expect(
      await updateProfileAction(
        null,
        form({ fullName: "Trần Thị Khách", phone: "" }),
      ),
    ).toMatchObject({
      ok: true,
    });
    expect((await getCurrentUser())?.phone).toBeNull();
  });

  it("returns field errors and the typed values", async () => {
    switchBrowser("profile-2");
    await redirectOf(
      loginAction(
        null,
        form({ email: "khach@keyhaus.local", password: "MoiMoi2026" }),
      ),
    );
    const result = await updateProfileAction(
      null,
      form({ fullName: "K", phone: "123" }),
    );
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        fullName: ["Họ và tên quá ngắn"],
        phone: ["Số điện thoại chưa đúng, ví dụ 0912 345 678"],
      },
      values: { fullName: "K", phone: "123" },
    });
  });

  it("requires a signed-in user", async () => {
    switchBrowser("nobody");
    expect(
      await redirectOf(
        updateProfileAction(null, form({ fullName: "Ai Đó", phone: "" })),
      ),
    ).toBe("/login?next=%2Faccount%2Fprofile");
  });
});
