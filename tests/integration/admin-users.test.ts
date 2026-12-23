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
  adjustPointsAction,
  changeRoleAction,
  lockUserAction,
  unlockUserAction,
} from "@/lib/actions/admin/users";
import { moveOrderAction } from "@/lib/actions/admin/orders";
import { loginAction } from "@/lib/actions/auth";
import { changeRole, lockAccount } from "@/lib/admin/users";
import type { AdminActor } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/dal";
import { listUsers, readUserFilters } from "@/lib/data/admin/users";
import { closeDb } from "@/lib/db/client";

import { ACCOUNTS, auditOf, idOf, signInAs } from "./helpers/admin";
import {
  form,
  NotFoundSignal,
  RedirectSignal,
  resetBrowsers,
  switchBrowser,
} from "./helpers/next-request";
import { raceFor } from "./helpers/race";
import {
  booksOutOfBalance,
  createCustomer,
  order,
  pointsOf,
  resetShop,
  type TestVariant,
} from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";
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
vi.mock(
  "next/server",
  async () => (await import("./helpers/next-request")).nextServerMock,
);

// PLAN 7.5: accounts, and the promise that the shop never locks itself out.

let shop: TestVariant[];

beforeAll(async () => {
  shop = await resetShop();
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.admin);
});

afterAll(closeDb);

const setRole = (id: number, role: string) =>
  changeRoleAction(null, form({ id: String(id), role }));
const lock = (id: number, reason = "Đặt đơn ảo") =>
  lockUserAction(null, form({ id: String(id), reason }));
const unlock = (id: number) => unlockUserAction(null, form({ id: String(id) }));
const points = (id: number, delta: string, note: string) =>
  adjustPointsAction(null, form({ id: String(id), delta, note }));

const activeAdmins = () =>
  scalar(
    "SELECT COUNT(*) FROM users WHERE role = 'admin' AND locked_at IS NULL",
  );
const actor = (id: number): AdminActor => ({
  id,
  role: "admin",
  ip: "203.0.113.10",
});

let serial = 0;
const newUser = (role: "customer" | "staff" | "admin") => {
  serial += 1;
  const email = `nguoi-${serial}@example.com`;
  return createTestUser({ email, role }).then((id) => ({ id, email }));
};

describe("roles", () => {
  it("takes effect at once: the old session is worth nothing", async () => {
    const staff = await newUser("staff");
    await signInAs(staff.email);
    expect((await getCurrentUser())?.role).toBe("staff");

    switchBrowser(ACCOUNTS.admin);
    const entries = await auditOf(async () => {
      expect(await setRole(staff.id, "customer")).toMatchObject({ ok: true });
    });
    expect(entries).toMatchObject([
      {
        actorId: await idOf(ACCOUNTS.admin),
        action: "user.role_change",
        entityType: "user",
        entityId: String(staff.id),
        changes: { role: ["staff", "customer"] },
      },
    ]);

    switchBrowser(staff.email);
    expect(await getCurrentUser()).toBeNull();
    await expect(moveOrderAction(null, form({}))).rejects.toThrow(
      RedirectSignal,
    );
    // Signing in again brings the new role, not the old one.
    await signInAs(staff.email);
    await expect(moveOrderAction(null, form({}))).rejects.toThrow(
      NotFoundSignal,
    );
  });

  it("makes a customer staff", async () => {
    const user = await newUser("customer");
    expect(await setRole(user.id, "staff")).toMatchObject({ ok: true });
    await signInAs(user.email);
    expect((await getCurrentUser())?.role).toBe("staff");
  });

  it("refuses unknown roles, unknown people and a change that is none", async () => {
    const user = await newUser("customer");
    expect(await setRole(user.id, "owner")).toMatchObject({ ok: false });
    expect(await setRole(999_999, "staff")).toMatchObject({ ok: false });
    expect(await auditOf(() => setRole(user.id, "customer"))).toEqual([]);
  });
});

describe("the last admin", () => {
  it("cannot demote or lock themselves", async () => {
    const me = await idOf(ACCOUNTS.admin);
    for (const result of [
      await setRole(me, "staff"),
      await setRole(me, "admin"),
      await lock(me),
    ]) {
      expect(result).toMatchObject({ ok: false });
    }
    expect(await activeAdmins()).toBe(1);
  });

  it("is still there after two admins demote each other at once", async () => {
    const first = await idOf(ACCOUNTS.admin);
    for (const change of [
      (by: number, id: number) =>
        changeRole(actor(by), { id, role: "customer" }, new Date()),
      (by: number, id: number) =>
        lockAccount(actor(by), { id, reason: "Thử" }, new Date()),
    ]) {
      const second = (await newUser("admin")).id;
      const results = await raceFor(
        {
          sql: "SELECT id FROM users WHERE id IN (?, ?) FOR UPDATE",
          params: [first, second],
        },
        [() => change(first, second), () => change(second, first)],
      );
      expect(results.map((result) => result.status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
      expect(await activeAdmins()).toBe(1);
      await query(
        "UPDATE users SET role = 'admin', locked_at = NULL WHERE id = ?",
        [first],
      );
      await query("UPDATE users SET role = 'customer' WHERE id = ?", [second]);
    }
  });

  it("can hand over: another admin may go when one is left", async () => {
    const other = await newUser("admin");
    expect(await setRole(other.id, "staff")).toMatchObject({ ok: true });
    expect(await activeAdmins()).toBe(1);
  });
});

describe("locking an account", () => {
  it("signs the person out everywhere and keeps them out", async () => {
    const user = await newUser("customer");
    await signInAs(user.email);
    switchBrowser(ACCOUNTS.admin);
    const entries = await auditOf(() => lock(user.id));
    expect(entries[0]).toMatchObject({
      action: "user.lock",
      changes: {
        reason: [null, "Đặt đơn ảo"],
        locked_at: [null, expect.any(String)],
      },
    });
    expect(
      await scalar("SELECT COUNT(*) FROM sessions WHERE user_id = ?", [
        user.id,
      ]),
    ).toBe(0);
    switchBrowser(user.email);
    expect(await getCurrentUser()).toBeNull();
    const signIn = () =>
      loginAction(null, form({ email: user.email, password: TEST_PASSWORD }));
    expect(await signIn()).toMatchObject({ ok: false });

    switchBrowser(ACCOUNTS.admin);
    expect(await lock(user.id)).toMatchObject({ ok: false });
    expect(await unlock(user.id)).toMatchObject({ ok: true });
    expect(await unlock(user.id)).toMatchObject({ ok: false });
    switchBrowser(user.email);
    await expect(signIn()).rejects.toThrow(RedirectSignal);
  });

  it("wants a reason", async () => {
    const user = await newUser("customer");
    expect(await lock(user.id, "  ")).toMatchObject({
      ok: false,
      fieldErrors: { reason: expect.any(Array) },
    });
  });
});

describe("points by hand", () => {
  it("changes the wallet, the ledger and the audit log together", async () => {
    const { userId } = await createCustomer({ points: 100 });
    const entries = await auditOf(async () => {
      expect(await points(userId, "+50", "Bù đơn giao trễ")).toMatchObject({
        ok: true,
      });
    });
    expect(await pointsOf(userId)).toBe(150);
    expect(await booksOutOfBalance([], [userId])).toEqual([]);
    expect(
      await query(
        `SELECT delta, reason, note, balance_after AS balance FROM point_ledger
          WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
        [userId],
      ),
    ).toEqual([
      {
        delta: 50,
        reason: "admin_adjust",
        note: "Bù đơn giao trễ",
        balance: 150,
      },
    ]);
    expect(entries[0]).toMatchObject({
      action: "user.points_adjust",
      changes: {
        points_balance: [100, 150],
        note: [null, "Bù đơn giao trễ"],
      },
    });
  });

  it("wants a note and never goes below zero", async () => {
    const { userId } = await createCustomer({ points: 30 });
    expect(await points(userId, "10", "")).toMatchObject({
      ok: false,
      fieldErrors: { note: expect.any(Array) },
    });
    for (const delta of ["-31", "0", "abc", "200000"]) {
      expect(await points(userId, delta, "x"), delta).toMatchObject({
        ok: false,
        fieldErrors: { delta: expect.any(Array) },
      });
    }
    expect(await points(userId, "-30", "Thu hồi")).toMatchObject({ ok: true });
    expect(await pointsOf(userId)).toBe(0);
  });

  it("adds up with an order that spends points at the same moment", async () => {
    const { userId } = await createCustomer({ points: 200 });
    await Promise.all([
      order(userId, [[shop[0]?.id ?? 0, 1]], { points: 100 }),
      points(userId, "40", "Quà"),
      points(userId, "7", "Quà"),
    ]);
    expect(await pointsOf(userId)).toBe(200 - 100 + 47);
    expect(await booksOutOfBalance([], [userId])).toEqual([]);
  });
});

describe("the list", () => {
  it("finds and filters people, without their password hash", async () => {
    const user = await newUser("staff");
    await lock(user.id);
    const find = (params: Record<string, string>) =>
      listUsers(readUserFilters(params), 1);
    const found = await find({ q: user.email, role: "staff", state: "locked" });
    expect(found.items.map((row) => row.id)).toEqual([user.id]);
    expect(JSON.stringify(found)).not.toMatch(/password|\$2[aby]\$/i);
    expect((await find({ q: user.email, state: "active" })).total).toBe(0);
  });
});
