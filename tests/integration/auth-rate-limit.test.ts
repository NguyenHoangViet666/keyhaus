import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { loginAction } from "@/lib/actions/auth";
import { checkLoginRateLimit } from "@/lib/auth/rate-limit";
import { authenticate } from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session-config";
import { closeDb, pool } from "@/lib/db/client";

import {
  cookieJar,
  form,
  redirectOf,
  resetBrowsers,
  switchBrowser,
} from "./helpers/next-request";
import { resetTestDatabase, scalar } from "./helpers/test-db";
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

// PLAN 9 Phase 3 DoD: 5 wrong passwords lock the email for a while.
// PLAN 7.3: 5 wrong / 15 min / email, 20 failures / 15 min / IP.

const EMAIL = "khach@keyhaus.local";

beforeAll(async () => {
  await resetTestDatabase();
  await createTestUser({ email: EMAIL, fullName: "Trần Thị Khách" });
  await createTestUser({ email: "khach2@keyhaus.local" });
});

beforeEach(async () => {
  resetBrowsers();
  await pool.query("DELETE FROM login_attempts");
  await pool.query("DELETE FROM sessions");
});

afterAll(async () => {
  await closeDb();
});

/** Moves every recorded attempt `minutes` into the past. */
const age = (minutes: number) =>
  pool.query(
    "UPDATE login_attempts SET created_at = created_at - INTERVAL ? SECOND",
    [minutes * 60],
  );

const wrong = () =>
  loginAction(null, form({ email: EMAIL, password: "SaiMatKhau1" }));
const right = () =>
  loginAction(null, form({ email: EMAIL, password: TEST_PASSWORD }));
const errorOf = (result: Awaited<ReturnType<typeof loginAction>>) =>
  result && !result.ok ? result.error : null;

describe("login lockout per email", () => {
  it("locks after the 5th wrong password, even for the right one", async () => {
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      expect(errorOf(await wrong())).toBe("Email hoặc mật khẩu không đúng.");
    }
    // The 5th mistake already tells the user to wait.
    expect(errorOf(await wrong())).toBe(
      "Bạn đã nhập sai nhiều lần. Thử lại sau 15 phút, hoặc đặt lại mật khẩu.",
    );
    // Correct password while locked: still refused, no session.
    expect(errorOf(await right())).toMatch(
      /^Bạn đã nhập sai nhiều lần\. Thử lại sau 15 phút/,
    );
    expect(cookieJar().get(SESSION_COOKIE)).toBeUndefined();
    expect(await scalar("SELECT COUNT(*) FROM sessions")).toBe(0);
    // Blocked attempts are not recorded, so waiting is enough to get back in.
    expect(
      await scalar("SELECT COUNT(*) FROM login_attempts WHERE email = ?", [
        EMAIL,
      ]),
    ).toBe(5);
  });

  it("counts down the minutes and unlocks when the window has passed", async () => {
    for (let attempt = 1; attempt <= 5; attempt += 1) await wrong();
    await age(9);
    expect(errorOf(await right())).toMatch(/Thử lại sau 6 phút/);
    await age(6);
    expect(await redirectOf(right())).toBe("/account");
    expect(cookieJar().get(SESSION_COOKIE)?.value).toHaveLength(43);
  });

  it("a successful login clears the earlier mistakes", async () => {
    for (let attempt = 1; attempt <= 4; attempt += 1) await wrong();
    await redirectOf(right());
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      expect(errorOf(await wrong())).toBe("Email hoặc mật khẩu không đúng.");
    }
  });

  it("locks per email: other accounts on the same IP still work", async () => {
    for (let attempt = 1; attempt <= 5; attempt += 1) await wrong();
    expect(
      await redirectOf(
        loginAction(
          null,
          form({ email: "khach2@keyhaus.local", password: TEST_PASSWORD }),
        ),
      ),
    ).toBe("/account");
  });

  it("treats email case and spaces as the same account", async () => {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await loginAction(
        null,
        form({ email: `  KHACH@keyhaus.local `, password: "Sai12345" }),
      );
    }
    expect(errorOf(await right())).toMatch(/^Bạn đã nhập sai nhiều lần/);
  });
});

describe("login limit per IP", () => {
  it("refuses an IP after 20 failures in 15 minutes, whatever the email", async () => {
    switchBrowser("attacker", { "x-forwarded-for": "198.51.100.66" });
    // 19 earlier failures from this IP across many emails...
    await pool.query(
      `INSERT INTO login_attempts (email, ip, success, created_at)
       SELECT CONCAT('guess', n, '@example.com'), '198.51.100.66', 0, NOW(3) - INTERVAL n SECOND
         FROM (SELECT 1 n UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6
               UNION SELECT 7 UNION SELECT 8 UNION SELECT 9 UNION SELECT 10 UNION SELECT 11
               UNION SELECT 12 UNION SELECT 13 UNION SELECT 14 UNION SELECT 15 UNION SELECT 16
               UNION SELECT 17 UNION SELECT 18 UNION SELECT 19) seq`,
    );
    // ...the 20th is still checked normally, then the IP is paused.
    expect(
      errorOf(
        await loginAction(
          null,
          form({ email: "guess20@example.com", password: "Sai12345" }),
        ),
      ),
    ).toMatch(/^Bạn đã nhập sai nhiều lần\. Thử lại sau 15 phút/);
    expect(
      errorOf(
        await loginAction(
          null,
          form({ email: "khach2@keyhaus.local", password: TEST_PASSWORD }),
        ),
      ),
    ).toMatch(/^Bạn đã nhập sai nhiều lần/);

    // Another IP is not affected.
    switchBrowser("someone-else", { "x-forwarded-for": "198.51.100.77" });
    expect(
      await redirectOf(
        loginAction(
          null,
          form({ email: "khach2@keyhaus.local", password: TEST_PASSWORD }),
        ),
      ),
    ).toBe("/account");
  });

  it("does not pool requests whose IP is unknown", async () => {
    const meta = { ip: "unknown", userAgent: null };
    const now = new Date();
    for (let n = 0; n < 25; n += 1) {
      await pool.query(
        "INSERT INTO login_attempts (email, ip, success, created_at) VALUES (?, 'unknown', 0, NOW(3))",
        [`u${n}@example.com`],
      );
    }
    expect(
      await checkLoginRateLimit("khach2@keyhaus.local", "unknown", now),
    ).toEqual({
      limited: false,
    });
    const result = await authenticate(
      { email: "khach2@keyhaus.local", password: TEST_PASSWORD },
      meta,
      now,
    );
    expect(result.ok).toBe(true);
  });
});
