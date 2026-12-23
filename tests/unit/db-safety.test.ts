import { describe, expect, it } from "vitest";

import {
  assertE2eDatabase,
  assertResettableDatabase,
  assertTestDatabase,
  databaseNameFromUrl,
  UnsafeDatabaseResetError,
} from "@/lib/db/safety";

describe("assertResettableDatabase", () => {
  it("allows the project's own databases outside production", () => {
    for (const name of [
      "keyhaus",
      "keyhaus_test",
      "keyhaus_e2e",
      "keyhaus_ci_2",
    ]) {
      expect(() => assertResettableDatabase(name, "development")).not.toThrow();
      expect(() => assertResettableDatabase(name, "test")).not.toThrow();
    }
  });

  it("refuses any other database", () => {
    for (const name of [
      "mysql",
      "sys",
      "shop",
      "keyhaus2",
      "keyhaus-test",
      "KEYHAUS",
      "x_keyhaus",
      "keyhaus_",
    ]) {
      expect(() => assertResettableDatabase(name, "development")).toThrow(
        UnsafeDatabaseResetError,
      );
    }
  });

  it("refuses a URL without a database", () => {
    expect(() => assertResettableDatabase(null, "development")).toThrow(
      /does not select a database/,
    );
    expect(() => assertResettableDatabase("", "development")).toThrow(
      UnsafeDatabaseResetError,
    );
  });

  it("refuses everything in production", () => {
    expect(() => assertResettableDatabase("keyhaus", "production")).toThrow(
      /NODE_ENV=production/,
    );
  });
});

describe("assertTestDatabase", () => {
  it("only accepts keyhaus*_test databases", () => {
    expect(() => assertTestDatabase("keyhaus_test")).not.toThrow();
    expect(() => assertTestDatabase("keyhaus_ci_test")).not.toThrow();
    for (const name of [
      "keyhaus",
      "keyhaus_e2e",
      "test",
      "shop_test",
      null,
      undefined,
    ]) {
      expect(() => assertTestDatabase(name)).toThrow(UnsafeDatabaseResetError);
    }
  });
});

describe("assertE2eDatabase", () => {
  it("only accepts keyhaus*_e2e databases", () => {
    expect(() => assertE2eDatabase("keyhaus_e2e")).not.toThrow();
    expect(() => assertE2eDatabase("keyhaus_ci_e2e")).not.toThrow();
    for (const name of [
      "keyhaus",
      "keyhaus_test",
      "e2e",
      "shop_e2e",
      null,
      undefined,
    ]) {
      expect(() => assertE2eDatabase(name)).toThrow(UnsafeDatabaseResetError);
    }
  });
});

describe("databaseNameFromUrl", () => {
  it("reads the database name from a mysql URL", () => {
    expect(
      databaseNameFromUrl(
        "mysql://keyhaus:keyhaus@localhost:3306/keyhaus_test",
      ),
    ).toBe("keyhaus_test");
    expect(databaseNameFromUrl("mysql://u:p@db/keyhaus?charset=utf8mb4")).toBe(
      "keyhaus",
    );
  });

  it("returns null when the URL has no database", () => {
    expect(databaseNameFromUrl("mysql://u:p@localhost:3306")).toBeNull();
    expect(databaseNameFromUrl("mysql://u:p@localhost:3306/")).toBeNull();
  });
});
