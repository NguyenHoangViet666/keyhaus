import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeDb } from "@/lib/db/client";

import { createCustomer, order, orderRow, stockOf } from "./helpers/shop";
import { startSmtp } from "./helpers/smtp";
import { query, scalar, tableCounts } from "./helpers/test-db";

// The npm scripts themselves (PLAN 3.1, 6.8, 11), run as child processes the
// way a developer runs them. tests/setup/load-env.ts has already pointed
// DATABASE_URL at keyhaus_test, and child processes inherit it.

const exec = promisify(execFile);
const SCRIPT_TIMEOUT = 120_000;

type RunResult = { code: number; stdout: string; stderr: string };

async function npmRun(
  script: string,
  args: string[] = [],
  env: Record<string, string> = {},
): Promise<RunResult> {
  try {
    const { stdout, stderr } = await exec(
      "npm",
      ["run", "--silent", script, "--", ...args],
      {
        cwd: process.cwd(),
        env: { ...process.env, ...env },
        timeout: SCRIPT_TIMEOUT,
      },
    );
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code?: number; stdout?: string; stderr?: string };
    return {
      code: typeof failed.code === "number" ? failed.code : 1,
      stdout: failed.stdout ?? "",
      stderr: failed.stderr ?? "",
    };
  }
}

let tmpDir: string;

beforeAll(async () => {
  expect(process.env.DATABASE_URL).toMatch(/\/keyhaus_test(\?|$)/);
  tmpDir = await mkdtemp(path.join(os.tmpdir(), "keyhaus-wards-"));
});

afterAll(async () => {
  await rm(tmpDir, { recursive: true, force: true });
  await closeDb();
});

describe("npm run db:reset", () => {
  it(
    "drops the tables, migrates and seeds the test database",
    async () => {
      const result = await npmRun("db:reset", ["--skip-images"]);
      expect(result.stderr).toBe("");
      expect(result.code).toBe(0);
      expect(result.stdout).toMatch(/\[keyhaus_test\] Đã xóa \d+ bảng\./);
      expect(result.stdout).toContain("[keyhaus_test] Đã chạy migration.");
      expect(result.stdout).toMatch(
        /\[keyhaus_test\] Seed xong: products \d+, variants \d+, orders 60, reviews 30, users \d+\./,
      );
      expect(
        await scalar("SELECT COUNT(*) FROM products WHERE status = 'active'"),
      ).toBeGreaterThanOrEqual(40);
      expect(
        await scalar("SELECT COUNT(*) FROM variants"),
      ).toBeGreaterThanOrEqual(120);
      expect(
        await scalar(
          "SELECT COUNT(*) FROM users WHERE email LIKE '%@keyhaus.local'",
        ),
      ).toBe(4);
    },
    SCRIPT_TIMEOUT,
  );

  it(
    "starts from scratch when run again (same counts, not doubled)",
    async () => {
      const before = await tableCounts();
      const result = await npmRun("db:reset", ["--skip-images"]);
      expect(result.code).toBe(0);
      expect(await tableCounts()).toEqual(before);
    },
    SCRIPT_TIMEOUT,
  );
});

describe("npm run db:seed", () => {
  it(
    "skips an already seeded database without writing anything",
    async () => {
      const before = await tableCounts();
      const result = await npmRun("db:seed", ["--skip-images"]);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain("Bỏ qua seed");
      expect(await tableCounts()).toEqual(before);
    },
    SCRIPT_TIMEOUT,
  );
});

describe("npm run db:import-wards", () => {
  const wards = async () =>
    query<{ province_code: string; name: string }>(
      "SELECT province_code, name FROM wards ORDER BY province_code, name",
    );

  it(
    "imports a CSV and skips wards that already exist on a second run",
    async () => {
      expect(await scalar("SELECT COUNT(*) FROM wards")).toBe(0);
      const file = path.join(tmpDir, "wards.csv");
      await writeFile(
        file,
        "\uFEFFprovince_code,name\nHN,Phường Ba Đình\nHN,Phường Hoàn Kiếm\nhcm,  Phường  Sài Gòn \nHY,Xã Văn Giang\nHN,Phường Ba Đình\n",
        "utf8",
      );

      const first = await npmRun("db:import-wards", [file]);
      expect(first.code).toBe(0);
      expect(first.stdout).toContain("Đã thêm 4 xã/phường");
      expect(await wards()).toEqual([
        { province_code: "HCM", name: "Phường Sài Gòn" },
        { province_code: "HN", name: "Phường Ba Đình" },
        { province_code: "HN", name: "Phường Hoàn Kiếm" },
        { province_code: "HY", name: "Xã Văn Giang" },
      ]);

      const second = await npmRun("db:import-wards", [file]);
      expect(second.code).toBe(0);
      expect(second.stdout).toContain("Đã thêm 0 xã/phường");
      expect(await scalar("SELECT COUNT(*) FROM wards")).toBe(4);
    },
    SCRIPT_TIMEOUT,
  );

  it(
    "rejects a file with a bad line and writes nothing",
    async () => {
      const before = await wards();
      const file = path.join(tmpDir, "bad.csv");
      await writeFile(
        file,
        "province_code,name\nHN,Phường Mới\nXX,Phường Lạ\n",
        "utf8",
      );

      const result = await npmRun("db:import-wards", [file]);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("chưa ghi gì vào DB");
      expect(result.stderr).toContain("Dòng 3");
      expect(await wards()).toEqual(before);
    },
    SCRIPT_TIMEOUT,
  );
});

describe("npm run jobs", () => {
  const report = (cancelled: number, completed: number, sent: number) =>
    [
      `Đơn quá hạn thanh toán đã hủy: ${cancelled}`,
      `Đơn đã giao đủ 7 ngày đã chốt: ${completed}`,
      "Đơn chưa xử lý được: 0",
      `Email đã gửi: ${sent}, còn chờ gửi lại: 0, hỏng hẳn: 0`,
    ].join("\n");

  it(
    "cancels the overdue order, closes the old one and mails the customer once",
    async () => {
      // Whatever the seed left behind is out of the way.
      expect((await npmRun("jobs")).code).toBe(0);
      const { userId, email } = await createCustomer();
      const variantId = await scalar(
        `SELECT MIN(v.id) FROM variants v JOIN products p ON p.id = v.product_id
          WHERE v.is_active AND p.status = 'active' AND v.stock > 3`,
      );
      const stock = await stockOf(variantId);
      const minutesAgo = (minutes: number) =>
        new Date(Date.now() - minutes * 60_000);
      const overdue = await order(
        userId,
        [[variantId, 1]],
        { paymentMethod: "vnpay" },
        minutesAgo(16),
      );
      const waiting = await order(
        userId,
        [[variantId, 1]],
        { paymentMethod: "vnpay" },
        minutesAgo(5),
      );
      const old = await order(
        userId,
        [[variantId, 1]],
        {},
        minutesAgo(60 * 24 * 9),
      );
      await query(
        "UPDATE orders SET status = 'delivered', delivered_at = ? WHERE code = ?",
        [minutesAgo(60 * 24 * 7 + 1), old.order.code],
      );
      expect(await stockOf(variantId)).toBe(stock - 3);

      const smtp = await startSmtp();
      try {
        const env = { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.port) };
        // Two at once, as when a slow run meets the next one.
        const runs = await Promise.all([
          npmRun("jobs", [], env),
          npmRun("jobs", [], env),
        ]);
        expect(runs.map((run) => run.stderr)).toEqual(["", ""]);
        expect(runs.map((run) => run.code)).toEqual([0, 0]);
        const again = await npmRun("jobs", [], env);
        expect(again.stdout.trim()).toBe(report(0, 0, 0));

        expect(smtp.mails).toHaveLength(1);
        expect(smtp.mails[0]).toContain(`To: ${email}`);
        expect(smtp.mails[0]).toContain(overdue.order.code);
      } finally {
        await smtp.close();
      }

      expect((await orderRow(overdue.order.code)).status).toBe("cancelled");
      expect((await orderRow(waiting.order.code)).status).toBe(
        "pending_payment",
      );
      expect((await orderRow(old.order.code)).status).toBe("completed");
      expect(await stockOf(variantId)).toBe(stock - 2);
      expect(
        await query(
          "SELECT status, error FROM outbox_emails WHERE `to` = ? AND status <> 'dev'",
          [email],
        ),
      ).toEqual([{ status: "sent", error: null }]);
    },
    SCRIPT_TIMEOUT,
  );

  it(
    "keeps a mail the server could not take, and sends it in a later run",
    async () => {
      const { userId, email } = await createCustomer();
      const variantId = await scalar(
        `SELECT MIN(v.id) FROM variants v JOIN products p ON p.id = v.product_id
          WHERE v.is_active AND p.status = 'active' AND v.stock > 3`,
      );
      await order(
        userId,
        [[variantId, 1]],
        { paymentMethod: "vnpay" },
        new Date(Date.now() - 16 * 60_000),
      );
      const smtp = await startSmtp();
      smtp.mode = "busy";
      const env = { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.port) };
      const read = () =>
        query<{ status: string; error: string | null }>(
          "SELECT status, error FROM outbox_emails WHERE `to` = ?",
          [email],
        );
      try {
        const down = await npmRun("jobs", [], env);
        expect(down.stdout).toContain("Đơn quá hạn thanh toán đã hủy: 1");
        expect(down.stdout).toContain(
          "Email đã gửi: 0, còn chờ gửi lại: 1, hỏng hẳn: 0",
        );
        const [kept] = await read();
        expect(kept?.status).toBe("queued");
        expect(kept?.error).toContain("421");

        smtp.mode = "up";
        await query(
          "UPDATE outbox_emails SET next_attempt_at = created_at WHERE `to` = ?",
          [email],
        );
        const back = await npmRun("jobs", [], env);
        expect(back.stdout.trim()).toBe(report(0, 0, 1));
      } finally {
        await smtp.close();
      }
      expect(await read()).toEqual([{ status: "sent", error: null }]);
      expect(smtp.mails).toHaveLength(1);
    },
    SCRIPT_TIMEOUT,
  );
});
