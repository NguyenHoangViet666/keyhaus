/**
 * Guards for destructive database maintenance (`npm run db:reset`, test resets).
 * Pure functions, unit-tested; no database imports.
 */

/** Only the project's own databases may be wiped: `keyhaus`, `keyhaus_test`, `keyhaus_*`. */
const PROJECT_DATABASE = /^keyhaus(?:_[a-z0-9_]+)?$/;

export class UnsafeDatabaseResetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeDatabaseResetError";
  }
}

/**
 * Throws unless dropping every table of `databaseName` is acceptable:
 * the name belongs to this project and we are not running in production.
 */
export function assertResettableDatabase(
  databaseName: string | null | undefined,
  nodeEnv: string | undefined,
): asserts databaseName is string {
  if (nodeEnv === "production") {
    throw new UnsafeDatabaseResetError(
      "Refusing to reset the database when NODE_ENV=production.",
    );
  }
  if (!databaseName) {
    throw new UnsafeDatabaseResetError(
      "Refusing to reset: the connection URL does not select a database.",
    );
  }
  if (!PROJECT_DATABASE.test(databaseName)) {
    throw new UnsafeDatabaseResetError(
      `Refusing to reset database "${databaseName}": only "keyhaus" or "keyhaus_*" databases can be reset.`,
    );
  }
}

/** Test runs must only ever touch a database whose name ends in `_test`. */
export function assertTestDatabase(
  databaseName: string | null | undefined,
): asserts databaseName is string {
  if (!databaseName || !/^keyhaus(?:_[a-z0-9_]+)?_test$/.test(databaseName)) {
    throw new UnsafeDatabaseResetError(
      `Integration tests must run against a keyhaus*_test database, got "${databaseName ?? "(none)"}".`,
    );
  }
}

/**
 * E2E runs wipe and seed their database on every start, so it must be one
 * whose name ends in `_e2e`: never the shop data of `npm run dev`.
 */
export function assertE2eDatabase(
  databaseName: string | null | undefined,
): asserts databaseName is string {
  if (!databaseName || !/^keyhaus(?:_[a-z0-9_]+)?_e2e$/.test(databaseName)) {
    throw new UnsafeDatabaseResetError(
      `E2E tests must run against a keyhaus*_e2e database, got "${databaseName ?? "(none)"}".`,
    );
  }
}

/** Database name from a `mysql://user:pass@host:port/name?…` URL. */
export function databaseNameFromUrl(url: string): string | null {
  const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  return name === "" ? null : name;
}
