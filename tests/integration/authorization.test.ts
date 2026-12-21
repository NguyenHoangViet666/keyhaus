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
import { getCurrentUser, requireRole, requireUser } from "@/lib/auth/dal";
import { STAFF_ROLES } from "@/lib/auth/types";
import { closeDb } from "@/lib/db/client";

import {
  cookieJar,
  form,
  NotFoundSignal,
  RedirectSignal,
  redirectOf,
  resetBrowsers,
  switchBrowser,
} from "./helpers/next-request";
import { resetTestDatabase } from "./helpers/test-db";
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

// PLAN 9 Phase 3 DoD: a `customer` opening /admin gets a 404.
// The admin layout and every admin page/action call
// requireRole(STAFF_ROLES) (src/app/admin/layout.tsx, page.tsx).

beforeAll(async () => {
  await resetTestDatabase();
  await createTestUser({
    email: "admin@keyhaus.local",
    role: "admin",
    fullName: "Quản Trị",
  });
  await createTestUser({
    email: "staff@keyhaus.local",
    role: "staff",
    fullName: "Nhân Viên",
  });
  await createTestUser({ email: "khach@keyhaus.local", role: "customer" });
});

beforeEach(() => {
  resetBrowsers();
});

afterAll(async () => {
  await closeDb();
});

async function signInAs(email: string) {
  switchBrowser(email);
  await redirectOf(loginAction(null, form({ email, password: TEST_PASSWORD })));
}

describe("requireRole(STAFF_ROLES) guards /admin", () => {
  it("customer: 404 (notFound), the admin area does not admit it exists", async () => {
    await signInAs("khach@keyhaus.local");
    expect((await getCurrentUser())?.role).toBe("customer");
    await expect(requireRole(STAFF_ROLES, "/admin")).rejects.toBeInstanceOf(
      NotFoundSignal,
    );
  });

  it("staff and admin get in", async () => {
    await signInAs("staff@keyhaus.local");
    expect(await requireRole(STAFF_ROLES)).toMatchObject({
      role: "staff",
      fullName: "Nhân Viên",
    });
    await signInAs("admin@keyhaus.local");
    expect(await requireRole(STAFF_ROLES)).toMatchObject({ role: "admin" });
  });

  it("admin-only sections refuse staff (PLAN 7.5)", async () => {
    await signInAs("staff@keyhaus.local");
    await expect(
      requireRole(["admin"], "/admin/products"),
    ).rejects.toBeInstanceOf(NotFoundSignal);
  });

  it("anonymous visitors are sent to log in, keeping where they were going", async () => {
    switchBrowser("anonymous");
    const error = await requireRole(STAFF_ROLES, "/admin/orders").catch(
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(RedirectSignal);
    expect((error as RedirectSignal).url).toBe("/login?next=%2Fadmin%2Forders");
  });

  it("a forged or stale cookie counts as anonymous", async () => {
    switchBrowser("forged");
    cookieJar().set("kh_session", {
      name: "kh_session",
      value: "A".repeat(43),
      options: {},
    });
    expect(await getCurrentUser()).toBeNull();
    await expect(requireUser("/account")).rejects.toBeInstanceOf(
      RedirectSignal,
    );
  });
});

describe("the user DTO", () => {
  it("never carries the password hash or lock state", async () => {
    await signInAs("khach@keyhaus.local");
    const user = await getCurrentUser();
    expect(Object.keys(user!).sort()).toEqual([
      "createdAt",
      "email",
      "emailVerified",
      "fullName",
      "id",
      "phone",
      "pointsBalance",
      "role",
    ]);
  });
});
