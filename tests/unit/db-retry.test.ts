import { describe, expect, it, vi } from "vitest";

import {
  ER_LOCK_DEADLOCK,
  isDeadlockError,
  retryOnDeadlock,
} from "@/lib/db/retry";

const deadlock = () =>
  Object.assign(new Error("Deadlock found when trying to get lock"), {
    errno: ER_LOCK_DEADLOCK,
    code: "ER_LOCK_DEADLOCK",
  });

const noDelay = { delayMs: () => 0 };

describe("isDeadlockError", () => {
  it("recognises the mysql2 error by errno or code", () => {
    expect(isDeadlockError(deadlock())).toBe(true);
    expect(isDeadlockError({ errno: 1213 })).toBe(true);
    expect(isDeadlockError({ code: "ER_LOCK_DEADLOCK" })).toBe(true);
  });

  it("walks the cause chain (Drizzle wraps driver errors)", () => {
    const wrapped = new Error("Failed query", {
      cause: new Error("outer", { cause: deadlock() }),
    });
    expect(isDeadlockError(wrapped)).toBe(true);
  });

  it("ignores other errors", () => {
    expect(isDeadlockError(new Error("boom"))).toBe(false);
    expect(isDeadlockError({ errno: 1205, code: "ER_LOCK_WAIT_TIMEOUT" })).toBe(
      false,
    );
    expect(isDeadlockError(null)).toBe(false);
    expect(isDeadlockError("ER_LOCK_DEADLOCK")).toBe(false);
  });

  it("stops on a cyclic cause chain", () => {
    const a: { cause?: unknown } = {};
    const b: { cause?: unknown } = { cause: a };
    a.cause = b;
    expect(isDeadlockError(a)).toBe(false);
  });
});

describe("retryOnDeadlock (PLAN 6.7)", () => {
  it("returns the first result when nothing fails", async () => {
    const fn = vi.fn(async () => 42);
    await expect(retryOnDeadlock(fn, noDelay)).resolves.toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries once by default after a deadlock", async () => {
    const onRetry = vi.fn();
    const fn = vi
      .fn()
      .mockRejectedValueOnce(deadlock())
      .mockResolvedValueOnce("ok");
    await expect(retryOnDeadlock(fn, { ...noDelay, onRetry })).resolves.toBe(
      "ok",
    );
    expect(fn).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry.mock.calls[0]?.[1]).toBe(1);
  });

  it("gives up after the allowed retries and rethrows the deadlock", async () => {
    const error = deadlock();
    const fn = vi.fn().mockRejectedValue(error);
    await expect(retryOnDeadlock(fn, noDelay)).rejects.toBe(error);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("can retry more than once when asked", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(deadlock())
      .mockRejectedValueOnce(deadlock())
      .mockResolvedValueOnce("third time");
    await expect(retryOnDeadlock(fn, { ...noDelay, retries: 2 })).resolves.toBe(
      "third time",
    );
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("never retries other errors", async () => {
    const error = new Error("duplicate entry");
    const fn = vi.fn().mockRejectedValue(error);
    await expect(retryOnDeadlock(fn, { ...noDelay, retries: 3 })).rejects.toBe(
      error,
    );
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("waits before retrying", async () => {
    vi.useFakeTimers();
    try {
      const fn = vi
        .fn()
        .mockRejectedValueOnce(deadlock())
        .mockResolvedValueOnce("ok");
      const result = retryOnDeadlock(fn, {
        delayMs: (attempt) => attempt * 100,
      });
      await vi.advanceTimersByTimeAsync(99);
      expect(fn).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(result).resolves.toBe("ok");
      expect(fn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
