import mysql, { type RowDataPacket } from "mysql2/promise";

import { E2E_DATABASE_URL } from "./config";

/**
 * The database behind the app under test. Tests read it to check what a page
 * cannot show; everything they change goes through the pages.
 */
export function openDb() {
  const pool = mysql.createPool({
    uri: E2E_DATABASE_URL,
    connectionLimit: 2,
    timezone: "Z",
  });

  async function rows<T extends object = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const [found] = await pool.query<RowDataPacket[]>(sql, params);
    return found as unknown as T[];
  }

  async function row<T extends object = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T> {
    const [first] = await rows<T>(sql, params);
    if (!first) throw new Error(`no row for: ${sql} ${params.join(", ")}`);
    return first;
  }

  /** First column of the first row, as a number. */
  const number = async (sql: string, params: unknown[] = []) =>
    Number(Object.values(await row(sql, params))[0]);

  return {
    rows,
    row,
    number,
    close: () => pool.end(),

    stock: (sku: string) =>
      number("SELECT stock FROM variants WHERE sku = ?", [sku]),
    couponUses: (code: string) =>
      number("SELECT used_count FROM coupons WHERE code = ?", [code]),
    points: (email: string) =>
      number("SELECT points_balance FROM users WHERE email = ?", [email]),
    order: (code: string) => row("SELECT * FROM orders WHERE code = ?", [code]),

    /** Every status in turn. No actor: the customer or the shop's own jobs. */
    orderEvents: (code: string) =>
      rows<{
        from: string | null;
        to: string;
        actor: string | null;
        note: string | null;
      }>(
        `SELECT e.from_status AS \`from\`, e.to_status AS \`to\`,
            u.email AS actor, e.note
          FROM order_events e JOIN orders o ON o.id = e.order_id
          LEFT JOIN users u ON u.id = e.actor_id
          WHERE o.code = ? ORDER BY e.id`,
        [code],
      ),
    payments: (code: string) =>
      rows<{ provider: string; amount: number; status: string }>(
        `SELECT p.provider, p.amount, p.status
          FROM payments p JOIN orders o ON o.id = p.order_id
          WHERE o.code = ? ORDER BY p.id`,
        [code],
      ),
    stockMovements: (code: string) =>
      rows<{ sku: string; delta: number; reason: string; stockAfter: number }>(
        `SELECT v.sku, m.delta, m.reason, m.stock_after AS stockAfter
          FROM inventory_movements m JOIN variants v ON v.id = m.variant_id
          JOIN orders o ON o.id = m.ref_id AND m.ref_type = 'order'
          WHERE o.code = ? ORDER BY m.id`,
        [code],
      ),
    pointLedger: (email: string) =>
      rows<{ delta: number; reason: string; balance: number }>(
        `SELECT l.delta, l.reason, l.balance_after AS balance
          FROM point_ledger l JOIN users u ON u.id = l.user_id
          WHERE u.email = ? ORDER BY l.id`,
        [email],
      ),
    /** Mails to one person, oldest first: what /dev/mailbox would list. */
    mails: (email: string) =>
      rows<{ subject: string; text: string; status: string }>(
        "SELECT subject, `text`, status FROM outbox_emails WHERE `to` = ? ORDER BY id",
        [email],
      ),
  };
}

export type Db = ReturnType<typeof openDb>;
