import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { forgotPasswordAction } from "@/lib/actions/auth";
import { requestPasswordReset } from "@/lib/auth/service";
import { closeDb } from "@/lib/db/client";
import {
  deliverMails,
  deliverQueuedMails,
  queueMail,
} from "@/lib/mail/transport";

import { form, runAfterTasks } from "./helpers/next-request";
import { query, resetTestDatabase, scalar } from "./helpers/test-db";
import { createTestUser } from "./helpers/users";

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

// PLAN 2.1: every mail goes through `outbox_emails`. What happens to it when
// the mail server is down, slow or says no, and when two processes are at it.

// Before any app module reads the environment.
const smtp = await vi.hoisted(async () => {
  const { startSmtp } = await import("./helpers/smtp");
  const server = await startSmtp();
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(server.port);
  return server;
});

type Row = {
  status: string;
  attempts: number;
  error: string | null;
  sent_at: Date | null;
  next_attempt_at: Date | null;
};

const EMAIL = "khach@keyhaus.local";
let count = 0;

const queue = () => {
  count += 1;
  return queueMail({
    to: `khach${count}@example.com`,
    subject: `Thư ${count}`,
    html: "<p>Chào bạn</p>",
    text: "Chào bạn",
  });
};

async function mail(id: number): Promise<Row> {
  const [row] = await query<Row>("SELECT * FROM outbox_emails WHERE id = ?", [
    id,
  ]);
  if (!row) throw new Error(`no mail ${id}`);
  return row;
}

/** The wait before the next attempt is over. */
const dueNow = (id: number) =>
  query(
    "UPDATE outbox_emails SET next_attempt_at = DATE_SUB(NOW(3), INTERVAL 1 SECOND) WHERE id = ?",
    [id],
  );

beforeAll(async () => {
  await resetTestDatabase();
  await createTestUser({ email: EMAIL, fullName: "Trần Thị Khách" });
});

beforeEach(async () => {
  smtp.reset();
  await query("DELETE FROM outbox_emails");
});

afterEach(() => {
  vi.useRealTimers();
  smtp.release();
});

afterAll(async () => {
  await smtp.close();
  await closeDb();
});

describe("a mail server that is down for a while", () => {
  it("keeps the mail, waits, and sends it when the server is back", async () => {
    const id = await queue();
    smtp.mode = "busy";
    await deliverMails([id]);

    const kept = await mail(id);
    expect(kept).toMatchObject({ status: "queued", sent_at: null });
    expect(kept.error).toContain("421");
    expect(kept.attempts).toBe(1);
    expect(kept.next_attempt_at!.getTime()).toBeGreaterThan(Date.now());

    // Not before its time, however often the job runs.
    smtp.mode = "up";
    expect(await deliverQueuedMails()).toEqual({
      sent: 0,
      failed: 0,
      waiting: 1,
    });
    await dueNow(id);
    expect(await deliverQueuedMails()).toEqual({
      sent: 1,
      failed: 0,
      waiting: 0,
    });
    expect(smtp.mails).toHaveLength(1);
    expect(await mail(id)).toMatchObject({
      status: "sent",
      attempts: 2,
      error: null,
      next_attempt_at: null,
    });
  });

  it("does not knock once per mail: the others wait without using up an attempt", async () => {
    const ids = [await queue(), await queue(), await queue()];
    smtp.mode = "busy";
    await deliverMails(ids);
    expect(smtp.connections()).toBe(1);

    const rows = await Promise.all(ids.map(mail));
    expect(rows.map((row) => row.status)).toEqual([
      "queued",
      "queued",
      "queued",
    ]);
    expect(rows.map((row) => row.attempts)).toEqual([1, 0, 0]);
  });

  it("gives up after the last attempt and says so", async () => {
    const id = await queue();
    await query("UPDATE outbox_emails SET attempts = 7 WHERE id = ?", [id]);
    smtp.mode = "busy";
    expect(await deliverQueuedMails()).toEqual({
      sent: 0,
      failed: 1,
      waiting: 0,
    });
    const lost = await mail(id);
    expect(lost).toMatchObject({ status: "failed", attempts: 8 });
    expect(lost.error).toContain("421");

    // For good.
    smtp.mode = "up";
    await deliverMails([id]);
    expect(await deliverQueuedMails()).toMatchObject({ sent: 0, failed: 0 });
    expect(smtp.mails).toHaveLength(0);
  });
});

describe("a recipient the server refuses", () => {
  it("fails at once, and the next mail still goes out", async () => {
    const refused = await queue();
    smtp.mode = "reject";
    await deliverMails([refused]);
    expect(await mail(refused)).toMatchObject({
      status: "failed",
      attempts: 1,
    });
    expect((await mail(refused)).error).toContain("550");

    smtp.mode = "up";
    const next = await queue();
    expect(await deliverQueuedMails()).toMatchObject({ sent: 1, failed: 0 });
    expect((await mail(next)).status).toBe("sent");
  });
});

describe("a mail server that hangs", () => {
  it("leaves the database connections to the shop", async () => {
    const ids = await Promise.all(Array.from({ length: 10 }, queue));
    smtp.mode = "hang";
    const sending = Promise.all(ids.map((id) => deliverMails([id])));
    try {
      await smtp.connected(10);
      const answer = await Promise.race([
        scalar("SELECT 1"),
        new Promise((resolve) =>
          setTimeout(() => resolve("no connection left"), 3_000),
        ),
      ]);
      expect(answer).toBe(1);
    } finally {
      smtp.release();
      await sending;
    }
    expect(smtp.mails).toHaveLength(10);
  });

  it("does not keep the person who forgot their password waiting", async () => {
    smtp.mode = "hang";
    const answered = forgotPasswordAction(null, form({ email: EMAIL }));
    try {
      const first = await Promise.race([
        answered.then((state) => state?.ok),
        smtp.connected(1).then(() => "waits for the mail server"),
      ]);
      expect(first).toBe(true);
    } finally {
      smtp.release();
      await answered;
    }
    await runAfterTasks();
    expect(smtp.mails).toHaveLength(1);
    expect(smtp.mails[0]).toContain(`To: ${EMAIL}`);
  });

  it("is left alone after 10 seconds, and tried again later", async () => {
    const id = await queue();
    smtp.mode = "hang";
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const sending = deliverMails([id]);
    await smtp.connected(1);
    await vi.advanceTimersByTimeAsync(10_000);
    await sending;
    expect(await mail(id)).toMatchObject({ status: "queued", attempts: 1 });
  }, 10_000);
});

describe("more than one process", () => {
  it("sends a mail once when several deliver it at the same moment", async () => {
    const ids = await Promise.all(Array.from({ length: 5 }, queue));
    const runs = await Promise.all([
      deliverQueuedMails(),
      deliverQueuedMails(),
      deliverQueuedMails(),
      deliverMails(ids),
    ]);
    expect(smtp.mails).toHaveLength(5);
    const subjects = smtp.mails.map((text) => /^Subject: .*$/m.exec(text)?.[0]);
    expect(new Set(subjects).size).toBe(5);
    expect(runs[0].failed + runs[1].failed + runs[2].failed).toBe(0);
    expect(
      await scalar("SELECT COUNT(*) FROM outbox_emails WHERE status = 'sent'"),
    ).toBe(5);
  });

  it("does not touch a mail another process is sending right now", async () => {
    const id = await queue();
    smtp.mode = "hang";
    const sending = deliverMails([id]);
    await smtp.connected(1);
    expect(await deliverQueuedMails()).toEqual({
      sent: 0,
      failed: 0,
      waiting: 1,
    });
    smtp.release();
    await sending;
    expect(smtp.mails).toHaveLength(1);
  });

  it("takes over a mail whose process died, once its time is up", async () => {
    const id = await queue();
    // What a process leaves behind when it is killed while sending.
    await query(
      "UPDATE outbox_emails SET attempts = 1, next_attempt_at = DATE_ADD(NOW(3), INTERVAL 5 MINUTE) WHERE id = ?",
      [id],
    );
    expect(await deliverQueuedMails()).toMatchObject({ sent: 0, waiting: 1 });
    await dueNow(id);
    expect(await deliverQueuedMails()).toMatchObject({ sent: 1, waiting: 0 });
  });

  it("does not try for ever when the process dies every time", async () => {
    const id = await queue();
    await query("UPDATE outbox_emails SET attempts = 8 WHERE id = ?", [id]);
    await dueNow(id);
    expect(await deliverQueuedMails()).toMatchObject({ sent: 0, failed: 1 });
    expect((await mail(id)).status).toBe("failed");
    expect(smtp.connections()).toBe(0);
  });
});

describe("a password reset link that is too old", () => {
  it("is not sent any more", async () => {
    await requestPasswordReset(EMAIL, new Date(Date.now() - 31 * 60_000));
    await runAfterTasks();
    await deliverQueuedMails();
    expect(smtp.mails).toHaveLength(0);
    const [row] = await query<Row>("SELECT * FROM outbox_emails");
    expect(row?.status).toBe("failed");
  });
});
