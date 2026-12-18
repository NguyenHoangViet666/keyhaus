import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Checks the MySQL set up by docker-compose.yml + docker/mysql/init (PLAN 2.1, 3.2):
// the dedicated test database exists, uses utf8mb4_unicode_ci and runs in UTC.
describe("test database (docker compose)", () => {
  let connection: mysql.Connection;

  beforeAll(async () => {
    const uri = process.env.DATABASE_URL_TEST;
    if (!uri) {
      throw new Error(
        "DATABASE_URL_TEST is not set. Copy .env.example to .env first.",
      );
    }
    connection = await mysql.createConnection({ uri, timezone: "Z" });
  });

  afterAll(async () => {
    await connection?.end();
  });

  async function selectOne(sql: string): Promise<Record<string, unknown>> {
    const [rows] = await connection.query<mysql.RowDataPacket[]>(sql);
    const row = rows[0];
    if (!row) throw new Error(`no row returned for: ${sql}`);
    return row;
  }

  it("points at the separate keyhaus_test database, never the dev one", async () => {
    expect(await selectOne("SELECT DATABASE() AS name")).toEqual({
      name: "keyhaus_test",
    });
  });

  it("uses utf8mb4 with utf8mb4_unicode_ci", async () => {
    expect(
      await selectOne(
        "SELECT @@character_set_database AS charset, @@collation_database AS collation",
      ),
    ).toEqual({ charset: "utf8mb4", collation: "utf8mb4_unicode_ci" });
  });

  it("runs the server in UTC", async () => {
    expect(
      await selectOne(
        "SELECT @@global.time_zone AS global_tz, TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW()) AS offset_minutes",
      ),
    ).toEqual({ global_tz: "+00:00", offset_minutes: 0 });
  });

  it("stores and compares Vietnamese text accent-insensitively", async () => {
    await connection.query(
      "CREATE TEMPORARY TABLE phase0_text (name VARCHAR(50) NOT NULL)",
    );
    try {
      await connection.query("INSERT INTO phase0_text (name) VALUES (?)", [
        "Bàn phím Hưng Yên",
      ]);
      expect(
        await selectOne(
          "SELECT name, name = 'ban phim hung yen' AS loose_match FROM phase0_text",
        ),
      ).toEqual({ name: "Bàn phím Hưng Yên", loose_match: 1 });
    } finally {
      await connection.query("DROP TEMPORARY TABLE phase0_text");
    }
  });
});
