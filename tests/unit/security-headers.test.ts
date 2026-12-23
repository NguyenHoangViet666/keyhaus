import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";
import {
  contentSecurityPolicy,
  headerRules,
  securityHeaders,
  type SecurityOptions,
} from "@/lib/security-headers";

const LIVE: SecurityOptions = {
  dev: false,
  appUrl: "https://keyhaus.vn",
  vnpayUrl: "https://pay.vnpay.vn/vpcpay.html",
};
const LOCAL: SecurityOptions = {
  dev: false,
  appUrl: "http://localhost:3000",
  vnpayUrl: "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
};
const DEV: SecurityOptions = { ...LOCAL, dev: true };

const policyOf = (options: SecurityOptions) =>
  new Map(
    contentSecurityPolicy(options)
      .split("; ")
      .map((directive) => {
        const [name = "", ...values] = directive.split(" ");
        return [name, values] as const;
      }),
  );

const headersOf = (options: SecurityOptions) =>
  new Map(securityHeaders(options).map(({ key, value }) => [key, value]));

describe("security headers (PLAN Phase 9)", () => {
  it("sends the four headers of the plan in every mode", () => {
    for (const options of [LIVE, LOCAL, DEV]) {
      const headers = headersOf(options);
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("X-Frame-Options")).toBe("DENY");
      expect(headers.get("Referrer-Policy")).toBe(
        "strict-origin-when-cross-origin",
      );
      expect(headers.get("Permissions-Policy")).toContain("camera=()");
    }
  });

  it("asks for https only in production behind an https address", () => {
    const hsts = "Strict-Transport-Security";
    expect(headersOf(LIVE).get(hsts)).toBe("max-age=31536000");
    expect(headersOf(LOCAL).has(hsts)).toBe(false);
    expect(headersOf(DEV).has(hsts)).toBe(false);
    expect(headersOf({ ...LIVE, dev: true }).has(hsts)).toBe(false);

    expect(policyOf(LIVE).has("upgrade-insecure-requests")).toBe(true);
    expect(policyOf(LOCAL).has("upgrade-insecure-requests")).toBe(false);
  });
});

describe("content security policy", () => {
  it("keeps every source to this site", () => {
    const policy = policyOf(LIVE);
    expect(policy.get("default-src")).toEqual(["'self'"]);
    expect(policy.get("connect-src")).toEqual(["'self'"]);
    expect(policy.get("object-src")).toEqual(["'none'"]);
    expect(policy.get("base-uri")).toEqual(["'self'"]);
    expect(policy.get("frame-ancestors")).toEqual(["'none'"]);
    // Injected markup cannot run `onerror=` and the like.
    expect(policy.get("script-src-attr")).toEqual(["'none'"]);
  });

  it("allows eval and web sockets in development only", () => {
    expect(policyOf(DEV).get("script-src")).toContain("'unsafe-eval'");
    expect(policyOf(DEV).get("connect-src")).toContain("ws:");
    for (const options of [LIVE, LOCAL]) {
      expect(policyOf(options).get("script-src")).toEqual([
        "'self'",
        "'unsafe-inline'",
      ]);
      expect(policyOf(options).get("connect-src")).toEqual(["'self'"]);
    }
  });

  it("lets a form lead to VNPay, and nowhere else", () => {
    expect(policyOf(LIVE).get("form-action")).toEqual([
      "'self'",
      "https://pay.vnpay.vn",
    ]);
    // Keys can be added after the build, so a blank URL means the sandbox.
    for (const vnpayUrl of [undefined, "", "not a url", "http://plain.vn/x"]) {
      expect(policyOf({ ...LIVE, vnpayUrl }).get("form-action")).toEqual([
        "'self'",
        "https://sandbox.vnpayment.vn",
      ]);
    }
  });
});

describe("header rules in next.config.ts", () => {
  const CSP = "Content-Security-Policy";

  it("covers every path, but leaves the policy of uploads to their route", () => {
    const [all, pages, ...rest] = headerRules(LIVE);
    expect(rest).toEqual([]);
    expect(all?.source).toBe("/:path*");
    expect(all?.headers.some(({ key }) => key === CSP)).toBe(false);
    expect(pages?.headers.map(({ key }) => key)).toEqual([CSP]);

    const matches = new RegExp(`^${pages?.source}$`);
    for (const path of ["/", "/p/abc", "/admin/orders", "/api/products"]) {
      expect(matches.test(path)).toBe(true);
    }
    expect(matches.test("/api/uploads/abc.webp")).toBe(false);
  });

  it("is wired into the config, without the X-Powered-By header", async () => {
    const rules = await nextConfig.headers?.();
    expect(rules?.map((rule) => rule.source)).toEqual(
      headerRules(LOCAL).map((rule) => rule.source),
    );
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
