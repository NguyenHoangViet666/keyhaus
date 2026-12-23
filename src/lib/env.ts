import "server-only";

import { z } from "zod";

/**
 * Server-side environment variables (PLAN section 4).
 *
 * `.env` files written from `.env.example` contain empty strings for optional
 * values (`SMTP_HOST=""`), so a blank value is treated exactly like a missing one.
 * Error messages never echo the offending value: several of these are secrets.
 */

const DEFAULT_MAIL_FROM = "KeyHaus <no-reply@keyhaus.local>";
const DEFAULT_VNPAY_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";

function blankToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

/** Wraps a schema so that `""` / whitespace-only input counts as "not set". */
function blankable<T extends z.ZodType>(schema: T) {
  return z.preprocess(blankToUndefined, schema);
}

/** Error map: "is required" when the variable is missing, `message` otherwise. */
function requiredOr(message: string) {
  return (issue: { input?: unknown }) =>
    issue.input === undefined ? "is required" : message;
}

const mysqlUrl = z.url({
  protocol: /^mysql$/,
  error: requiredOr("must be a mysql:// connection URL"),
});

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    DATABASE_URL: blankable(mysqlUrl),
    // Only the integration test runner needs this one.
    DATABASE_URL_TEST: blankable(mysqlUrl.optional()),

    APP_URL: blankable(
      z.url({
        protocol: /^https?$/,
        error: requiredOr("must be an http(s) URL"),
      }),
    ),
    SESSION_SECRET: blankable(
      z
        .string({ error: requiredOr("must be a string") })
        .min(32, "must be at least 32 characters long"),
    ),

    WAREHOUSE_PROVINCE_CODE: blankable(
      z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2,4}$/, "must be a 2-4 letter province code")
        .default("HY"),
    ),

    // Blank SMTP_HOST = write mail to the dev mailbox (outbox_emails).
    SMTP_HOST: blankable(z.string().trim().optional()),
    SMTP_PORT: blankable(
      z.coerce
        .number({ error: "must be a port number" })
        .int("must be a port number")
        .min(1, "must be between 1 and 65535")
        .max(65535, "must be between 1 and 65535")
        .default(587),
    ),
    SMTP_USER: blankable(z.string().optional()),
    SMTP_PASS: blankable(z.string().optional()),
    MAIL_FROM: blankable(z.string().trim().min(3).default(DEFAULT_MAIL_FROM)),

    // Blank VNPAY_TMN_CODE + VNPAY_HASH_SECRET = mock payment mode.
    VNPAY_TMN_CODE: blankable(z.string().trim().optional()),
    VNPAY_HASH_SECRET: blankable(z.string().trim().optional()),
    VNPAY_URL: blankable(
      z
        .url({ protocol: /^https$/, error: "must be an https URL" })
        .default(DEFAULT_VNPAY_URL),
    ),

    UPLOAD_MAX_MB: blankable(
      z.coerce
        .number({ error: "must be a number of megabytes" })
        .positive("must be greater than 0")
        .max(20, "must be at most 20")
        .default(2),
    ),
    // Absolute, or relative to the folder the server is started in.
    UPLOAD_DIR: blankable(z.string().trim().default("storage/uploads")),
  })
  .superRefine((env, ctx) => {
    const hasTmnCode = env.VNPAY_TMN_CODE !== undefined;
    const hasHashSecret = env.VNPAY_HASH_SECRET !== undefined;
    if (hasTmnCode !== hasHashSecret) {
      ctx.addIssue({
        code: "custom",
        path: [hasTmnCode ? "VNPAY_HASH_SECRET" : "VNPAY_TMN_CODE"],
        message:
          "VNPAY_TMN_CODE and VNPAY_HASH_SECRET must be set together (leave both empty for mock mode)",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      [
        "Invalid environment variables (compare your .env with .env.example):",
        ...problems.map((problem) => `  - ${problem}`),
      ].join("\n"),
    );
    this.name = "EnvValidationError";
    this.problems = problems;
  }
}

/** Validates a raw environment record. Throws `EnvValidationError` listing every problem. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((issue) => {
        const name = issue.path.map(String).join(".") || "(env)";
        return `${name}: ${issue.message}`;
      }),
    );
  }
  return result.data;
}

let cachedEnv: Env | undefined;

/**
 * Validated `process.env`, parsed once per server process.
 * `src/instrumentation.ts` calls this at startup so a bad config fails fast.
 */
export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}
