import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { loginAction, logoutAction, registerAction } from "@/lib/actions/auth";
import { getCurrentUser } from "@/lib/auth/dal";
import { verifyPassword } from "@/lib/auth/password";
import { SESSION_COOKIE } from "@/lib/auth/session-config";
import { hashToken } from "@/lib/auth/tokens";
import { closeDb } from "@/lib/db/client";

import {
  cookieJar,
  form,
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

// PLAN 9 Phase 3 DoD: register -> login -> logout, through the real Server
// Actions, the real session table and a simulated cookie jar.

beforeAll(async () => {
  await resetTestDatabase();
});

beforeEach(() => {
  resetBrowsers();
});

afterAll(async () => {
  await closeDb();
});

const sessionCookie = () => cookieJar().get(SESSION_COOKIE);
const sessionRowsFor = (email: string) =>
  scalar(
    "SELECT COUNT(*) FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = ?",
    [email],
  );

describe("register -> login -> logout", () => {
  const email = "an.nguyen@example.com";
  const password = "BanPhim75moi";

  it("registers a customer, signs them in and follows ?next=", async () => {
    const target = await redirectOf(
      registerAction(
        null,
        form({
          fullName: "  Nguyễn   Văn An ",
          email: " An.Nguyen@Example.com ",
          password,
          next: "/checkout",
        }),
      ),
    );
    expect(target).toBe("/checkout");

    const [user] = await query<{
      id: number;
      email: string;
      full_name: string;
      role: string;
      points_balance: number;
      password_hash: string;
    }>("SELECT * FROM users WHERE email = ?", [email]);
    expect(user).toMatchObject({
      email,
      full_name: "Nguyễn Văn An",
      role: "customer",
      points_balance: 0,
    });
    // bcrypt cost 12, never the plain password (PLAN 7.2).
    expect(user!.password_hash).toMatch(/^\$2[aby]\$12\$/);
    expect(await verifyPassword(password, user!.password_hash)).toBe(true);

    // Cookie holds the raw token; the table only its SHA-256 (PLAN 7.1).
    const cookie = sessionCookie();
    expect(cookie?.value).toHaveLength(43);
    expect(cookie?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 2_592_000,
    });
    const [session] = await query<{
      id: string;
      user_id: number;
      expires_at: Date;
      ip: string;
      user_agent: string;
    }>("SELECT * FROM sessions WHERE user_id = ?", [user!.id]);
    expect(session?.id).toBe(hashToken(cookie!.value));
    expect(session?.ip).toBe("203.0.113.10");
    expect(session?.user_agent).toBe("vitest");
    const days = (session!.expires_at.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);

    expect(await getCurrentUser()).toMatchObject({
      email,
      fullName: "Nguyễn Văn An",
      role: "customer",
    });
  });

  it("refuses a second account with the same email, keeping what was typed", async () => {
    const result = await registerAction(
      null,
      form({
        fullName: "Người Khác",
        email: "AN.NGUYEN@example.com",
        password: "Khac12345",
      }),
    );
    expect(result).toMatchObject({
      ok: false,
      values: { fullName: "Người Khác", email: "AN.NGUYEN@example.com" },
    });
    expect(result && !result.ok && result.fieldErrors?.email?.[0]).toMatch(
      /đã có tài khoản/,
    );
    expect(sessionCookie()).toBeUndefined();
    expect(
      await scalar("SELECT COUNT(*) FROM users WHERE email = ?", [email]),
    ).toBe(1);
  });

  it("rejects weak passwords with field errors and no account", async () => {
    const result = await registerAction(
      null,
      form({
        fullName: "Yếu",
        email: "weak@example.com",
        password: "abcdefgh",
      }),
    );
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { password: ["Mật khẩu cần có cả chữ và số"] },
    });
    expect(
      await scalar(
        "SELECT COUNT(*) FROM users WHERE email = 'weak@example.com'",
      ),
    ).toBe(0);
  });

  it("logs out: the session row and the cookie are gone", async () => {
    switchBrowser("laptop");
    await redirectOf(loginAction(null, form({ email, password })));
    const token = sessionCookie()!.value;
    expect(await sessionRowsFor(email)).toBe(2); // phone from the register test + laptop

    expect(await redirectOf(logoutAction())).toBe("/");
    expect(sessionCookie()).toBeUndefined();
    expect(
      await scalar("SELECT COUNT(*) FROM sessions WHERE id = ?", [
        hashToken(token),
      ]),
    ).toBe(0);
    expect(await getCurrentUser()).toBeNull();
    // Only this device signed out.
    expect(await sessionRowsFor(email)).toBe(1);
  });

  it("logs in again with the right password and lands on the safe next path", async () => {
    switchBrowser("tablet");
    expect(
      await redirectOf(
        loginAction(
          null,
          form({
            email: "An.Nguyen@example.com",
            password,
            next: "/account/orders",
          }),
        ),
      ),
    ).toBe("/account/orders");
    expect((await getCurrentUser())?.email).toBe(email);

    switchBrowser("tablet-2");
    expect(
      await redirectOf(
        loginAction(
          null,
          form({ email, password, next: "https://evil.example/" }),
        ),
      ),
    ).toBe("/account");
    switchBrowser("tablet-3");
    expect(
      await redirectOf(
        loginAction(null, form({ email, password, next: "//evil.example" })),
      ),
    ).toBe("/account");
  });

  it("records attempts and last_login_at", async () => {
    const successes = await scalar(
      "SELECT COUNT(*) FROM login_attempts WHERE email = ? AND success = 1",
      [email],
    );
    expect(successes).toBe(4);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM users WHERE email = ? AND last_login_at IS NOT NULL",
        [email],
      ),
    ).toBe(1);
  });

  it("replaces the browser's previous session on a new login (no fixation)", async () => {
    switchBrowser("shared");
    await redirectOf(loginAction(null, form({ email, password })));
    const first = sessionCookie()!.value;
    await redirectOf(loginAction(null, form({ email, password })));
    const second = sessionCookie()!.value;
    expect(second).not.toBe(first);
    expect(
      await scalar("SELECT COUNT(*) FROM sessions WHERE id = ?", [
        hashToken(first),
      ]),
    ).toBe(0);
    expect(
      await scalar("SELECT COUNT(*) FROM sessions WHERE id = ?", [
        hashToken(second),
      ]),
    ).toBe(1);
  });
});

describe("login failures", () => {
  beforeAll(async () => {
    await createTestUser({ email: "khoa@example.com", locked: true });
  });

  it("says the same thing for an unknown email and a wrong password", async () => {
    switchBrowser("guess", { "x-forwarded-for": "198.51.100.1" });
    const unknown = await loginAction(
      null,
      form({ email: "nobody@example.com", password: "Whatever1" }),
    );
    const wrong = await loginAction(
      null,
      form({ email: "an.nguyen@example.com", password: "Wrong12345" }),
    );
    expect(unknown).toEqual({
      ok: false,
      error: "Email hoặc mật khẩu không đúng.",
      values: { email: "nobody@example.com" },
    });
    expect(wrong && !wrong.ok && wrong.error).toBe(
      "Email hoặc mật khẩu không đúng.",
    );
    expect(sessionCookie()).toBeUndefined();
  });

  it("only reveals a lock once the password is right", async () => {
    switchBrowser("locked", { "x-forwarded-for": "198.51.100.2" });
    const wrong = await loginAction(
      null,
      form({ email: "khoa@example.com", password: "Wrong12345" }),
    );
    expect(wrong && !wrong.ok && wrong.error).toBe(
      "Email hoặc mật khẩu không đúng.",
    );
    const right = await loginAction(
      null,
      form({ email: "khoa@example.com", password: TEST_PASSWORD }),
    );
    expect(right && !right.ok && right.error).toMatch(/đang bị khoá/);
    expect(sessionCookie()).toBeUndefined();
  });

  it("validates input before touching the database", async () => {
    const result = await loginAction(
      null,
      form({ email: "not-an-email", password: "" }),
    );
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        email: ["Email chưa đúng định dạng, ví dụ ten@gmail.com"],
        password: ["Nhập mật khẩu"],
      },
    });
  });
});
