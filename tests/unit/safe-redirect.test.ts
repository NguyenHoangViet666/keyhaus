import { describe, expect, it } from "vitest";

import {
  DEFAULT_AFTER_LOGIN,
  loginPathFor,
  safeNextPath,
} from "@/lib/auth/safe-redirect";

describe("safeNextPath (PLAN 8.3, 13: no open redirect)", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(safeNextPath("/account")).toBe("/account");
    expect(safeNextPath("/account/orders?page=2")).toBe(
      "/account/orders?page=2",
    );
    expect(safeNextPath("/c/ban-phim?layout=75%25#top")).toBe(
      "/c/ban-phim?layout=75%25#top",
    );
    expect(safeNextPath("  /checkout  ")).toBe("/checkout");
  });

  it("falls back for anything that is not a path", () => {
    for (const value of [
      undefined,
      null,
      42,
      {},
      "",
      "   ",
      "account",
      "?next=/x",
      "#a",
    ]) {
      expect(safeNextPath(value)).toBe(DEFAULT_AFTER_LOGIN);
    }
  });

  it("rejects absolute and protocol-relative URLs", () => {
    for (const value of [
      "https://evil.example",
      "http://evil.example/account",
      "//evil.example",
      "//evil.example/account",
      "javascript:alert(1)",
      "data:text/html,hi",
    ]) {
      expect(safeNextPath(value)).toBe(DEFAULT_AFTER_LOGIN);
    }
  });

  it("rejects backslash and control-character tricks", () => {
    for (const value of [
      "/\\evil.example",
      "/\\/evil.example",
      "\\\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "/account\u0000",
    ]) {
      expect(safeNextPath(value)).toBe(DEFAULT_AFTER_LOGIN);
    }
  });

  it("never sends the user back to an auth page", () => {
    expect(safeNextPath("/login")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeNextPath("/login?next=/account")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeNextPath("/register")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeNextPath("/reset-password?token=x")).toBe(DEFAULT_AFTER_LOGIN);
    // A path that only starts with the same letters is fine.
    expect(safeNextPath("/login-help")).toBe("/login-help");
  });

  it("normalises dot segments without leaving the site", () => {
    expect(safeNextPath("/account/../admin")).toBe("/admin");
    expect(safeNextPath("/../../etc/passwd")).toBe("/etc/passwd");
  });

  it("caps the length and uses the given fallback", () => {
    expect(safeNextPath(`/${"a".repeat(600)}`)).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeNextPath("https://evil.example", "/")).toBe("/");
  });
});

describe("loginPathFor", () => {
  it("encodes the path into ?next=", () => {
    expect(loginPathFor("/account/orders?page=2")).toBe(
      "/login?next=%2Faccount%2Forders%3Fpage%3D2",
    );
    expect(loginPathFor("/admin")).toBe("/login?next=%2Fadmin");
  });

  it("drops unsafe paths", () => {
    expect(loginPathFor("//evil.example")).toBe("/login");
  });
});
