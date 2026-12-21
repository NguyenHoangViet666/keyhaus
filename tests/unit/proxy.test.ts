import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { SESSION_COOKIE } from "@/lib/auth/session-config";
import { config, proxy } from "@/proxy";

const TOKEN = "A".repeat(43);

function request(
  path: string,
  {
    cookie,
    method = "GET",
    headers = {},
  }: {
    cookie?: string;
    method?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const init: Record<string, string> = { ...headers };
  if (cookie !== undefined) init.cookie = `${SESSION_COOKIE}=${cookie}`;
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    method,
    headers: init,
  });
}

const setCookie = (response: Response) =>
  response.headers.get("set-cookie") ?? "";

describe("proxy: early redirect (PLAN 7.4)", () => {
  it.each([
    "/account",
    "/account/orders",
    "/checkout",
    "/admin",
    "/admin/products",
  ])("sends %s without a session cookie to /login?next=", (path) => {
    const response = proxy(request(path));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe(path);
  });

  it("keeps the query string in next", () => {
    const response = proxy(request("/account/orders?page=2"));
    expect(
      new URL(response.headers.get("location")!).searchParams.get("next"),
    ).toBe("/account/orders?page=2");
  });

  it("lets public pages and look-alike paths through", () => {
    for (const path of [
      "/",
      "/login",
      "/c/ban-phim",
      "/accounting",
      "/administrator",
    ]) {
      expect(proxy(request(path)).headers.get("location")).toBeNull();
    }
  });

  it("does not redirect POSTs (Server Actions check the session themselves)", () => {
    expect(
      proxy(request("/account/profile", { method: "POST" })).headers.get(
        "location",
      ),
    ).toBeNull();
  });

  it("lets a request with a session cookie through; the DAL decides", () => {
    expect(
      proxy(request("/admin", { cookie: TOKEN })).headers.get("location"),
    ).toBeNull();
  });

  it("treats a malformed cookie as missing and deletes it", () => {
    const response = proxy(request("/account", { cookie: "garbage" }));
    expect(response.status).toBe(307);
    expect(setCookie(response)).toMatch(new RegExp(`${SESSION_COOKIE}=;`));
  });
});

describe("proxy: sliding cookie (PLAN 7.1)", () => {
  it("re-issues the cookie for 30 days on a full page load", () => {
    const response = proxy(
      request("/", {
        cookie: TOKEN,
        headers: { "sec-fetch-dest": "document" },
      }),
    );
    const header = setCookie(response);
    expect(header).toContain(`${SESSION_COOKIE}=${TOKEN}`);
    expect(header).toContain("Max-Age=2592000");
    expect(header.toLowerCase()).toContain("httponly");
    expect(header.toLowerCase()).toContain("samesite=lax");
  });

  it("leaves client navigations and prefetches alone", () => {
    const rsc = proxy(
      request("/", { cookie: TOKEN, headers: { rsc: "1", accept: "*/*" } }),
    );
    expect(setCookie(rsc)).toBe("");
    const fetchDest = proxy(
      request("/", { cookie: TOKEN, headers: { "sec-fetch-dest": "empty" } }),
    );
    expect(setCookie(fetchDest)).toBe("");
  });
});

describe("proxy matcher", () => {
  const matcher = new RegExp(
    `^${config.matcher[0]!.replace("/((?!", "/(?!(?:").replace(").*)", ")).*")}$`,
  );
  it("skips assets and API routes", () => {
    expect(matcher.test("/account")).toBe(true);
    expect(matcher.test("/")).toBe(true);
    expect(matcher.test("/_next/static/chunk.js")).toBe(false);
    expect(matcher.test("/api/search/suggest")).toBe(false);
    expect(matcher.test("/seed/keyboard.svg")).toBe(false);
  });
});
