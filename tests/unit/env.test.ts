import { readFileSync } from "node:fs";
import { parseEnv as parseDotenv } from "node:util";

import { describe, expect, it } from "vitest";

import { EnvValidationError, parseEnv } from "@/lib/env";

const validEnv = {
  DATABASE_URL: "mysql://keyhaus:keyhaus@localhost:3306/keyhaus",
  APP_URL: "http://localhost:3000",
  SESSION_SECRET: "x".repeat(32),
} satisfies Record<string, string>;

function problemsFor(source: Record<string, string | undefined>): string[] {
  try {
    parseEnv(source);
  } catch (error) {
    if (error instanceof EnvValidationError) return [...error.problems];
    throw error;
  }
  throw new Error("expected parseEnv to throw");
}

describe("parseEnv", () => {
  it("accepts the committed .env.example as-is", () => {
    const example = parseDotenv(
      readFileSync(new URL("../../.env.example", import.meta.url), "utf8"),
    );
    const env = parseEnv(example);

    expect(env.DATABASE_URL).toBe(
      "mysql://keyhaus:keyhaus@localhost:3306/keyhaus",
    );
    expect(env.DATABASE_URL_TEST).toBe(
      "mysql://keyhaus:keyhaus@localhost:3306/keyhaus_test",
    );
    expect(env.WAREHOUSE_PROVINCE_CODE).toBe("HY");
    expect(env.SMTP_PORT).toBe(587);
    expect(env.UPLOAD_MAX_MB).toBe(2);
    // Blank SMTP/VNPay values in the example mean "dev mailbox" and "mock payments".
    expect(env.SMTP_HOST).toBeUndefined();
    expect(env.VNPAY_TMN_CODE).toBeUndefined();
    expect(env.VNPAY_HASH_SECRET).toBeUndefined();
  });

  it("fills defaults for every optional variable", () => {
    const env = parseEnv(validEnv);

    expect(env).toMatchObject({
      NODE_ENV: "development",
      WAREHOUSE_PROVINCE_CODE: "HY",
      SMTP_PORT: 587,
      MAIL_FROM: "KeyHaus <no-reply@keyhaus.local>",
      VNPAY_URL: "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
      UPLOAD_MAX_MB: 2,
    });
    expect(env.DATABASE_URL_TEST).toBeUndefined();
  });

  it("lists every missing required variable at once", () => {
    expect(problemsFor({})).toEqual([
      "DATABASE_URL: is required",
      "APP_URL: is required",
      "SESSION_SECRET: is required",
    ]);
  });

  it("treats blank required values as missing", () => {
    expect(problemsFor({ ...validEnv, DATABASE_URL: "   " })).toEqual([
      "DATABASE_URL: is required",
    ]);
  });

  it("rejects a non-MySQL database URL", () => {
    expect(
      problemsFor({ ...validEnv, DATABASE_URL: "postgres://u:p@localhost/db" }),
    ).toEqual(["DATABASE_URL: must be a mysql:// connection URL"]);
  });

  it("rejects a session secret shorter than 32 characters without echoing it", () => {
    const secret = "too-short-secret";
    const error = (() => {
      try {
        parseEnv({ ...validEnv, SESSION_SECRET: secret });
      } catch (caught) {
        return caught;
      }
    })();

    expect(error).toBeInstanceOf(EnvValidationError);
    expect((error as EnvValidationError).problems).toEqual([
      "SESSION_SECRET: must be at least 32 characters long",
    ]);
    expect((error as EnvValidationError).message).not.toContain(secret);
  });

  it("coerces numeric variables and validates their range", () => {
    const env = parseEnv({
      ...validEnv,
      SMTP_PORT: "2525",
      UPLOAD_MAX_MB: "5",
    });
    expect(env.SMTP_PORT).toBe(2525);
    expect(env.UPLOAD_MAX_MB).toBe(5);

    expect(problemsFor({ ...validEnv, SMTP_PORT: "smtp" })).toEqual([
      "SMTP_PORT: must be a port number",
    ]);
    expect(problemsFor({ ...validEnv, SMTP_PORT: "70000" })).toEqual([
      "SMTP_PORT: must be between 1 and 65535",
    ]);
    expect(problemsFor({ ...validEnv, UPLOAD_MAX_MB: "0" })).toEqual([
      "UPLOAD_MAX_MB: must be greater than 0",
    ]);
  });

  it("normalises the warehouse province code to upper case", () => {
    expect(
      parseEnv({ ...validEnv, WAREHOUSE_PROVINCE_CODE: " hn " })
        .WAREHOUSE_PROVINCE_CODE,
    ).toBe("HN");
    expect(
      problemsFor({ ...validEnv, WAREHOUSE_PROVINCE_CODE: "Hưng Yên" }),
    ).toEqual(["WAREHOUSE_PROVINCE_CODE: must be a 2-4 letter province code"]);
  });

  it("requires VNPay code and secret together", () => {
    expect(problemsFor({ ...validEnv, VNPAY_TMN_CODE: "DEMO1234" })).toEqual([
      "VNPAY_HASH_SECRET: VNPAY_TMN_CODE and VNPAY_HASH_SECRET must be set together (leave both empty for mock mode)",
    ]);
    expect(problemsFor({ ...validEnv, VNPAY_HASH_SECRET: "secret" })).toEqual([
      "VNPAY_TMN_CODE: VNPAY_TMN_CODE and VNPAY_HASH_SECRET must be set together (leave both empty for mock mode)",
    ]);

    const env = parseEnv({
      ...validEnv,
      VNPAY_TMN_CODE: "DEMO1234",
      VNPAY_HASH_SECRET: "secret",
    });
    expect(env.VNPAY_TMN_CODE).toBe("DEMO1234");
  });

  it("ignores unrelated variables from the process environment", () => {
    const env = parseEnv({ ...validEnv, PATH: "/usr/bin", HOME: "/root" });
    expect(env).not.toHaveProperty("PATH");
    expect(env).not.toHaveProperty("HOME");
  });
});
