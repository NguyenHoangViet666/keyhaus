import { describe, expect, it } from "vitest";

import { clientIp, UNKNOWN_IP, userAgent } from "@/lib/auth/request-info";

const h = (init: Record<string, string>) => new Headers(init);

describe("clientIp", () => {
  it("uses the right-most X-Forwarded-For entry (added by the nearest proxy)", () => {
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7" }))).toBe(
      "203.0.113.7",
    );
    expect(
      clientIp(h({ "x-forwarded-for": "1.1.1.1, 10.0.0.2, 198.51.100.4" })),
    ).toBe("198.51.100.4");
  });

  it("unwraps IPv4-mapped IPv6 and ports", () => {
    expect(clientIp(h({ "x-forwarded-for": "::ffff:127.0.0.1" }))).toBe(
      "127.0.0.1",
    );
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7:51234" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIp(h({ "x-forwarded-for": "[2001:db8::1]:443" }))).toBe(
      "2001:db8::1",
    );
    expect(clientIp(h({ "x-forwarded-for": "::1" }))).toBe("::1");
  });

  it("falls back to X-Real-IP, then unknown", () => {
    expect(clientIp(h({ "x-real-ip": "198.51.100.9" }))).toBe("198.51.100.9");
    expect(clientIp(h({ "x-forwarded-for": "not-an-ip" }))).toBe(UNKNOWN_IP);
    expect(clientIp(h({}))).toBe(UNKNOWN_IP);
  });

  it("never returns more than the column allows", () => {
    expect(
      clientIp(h({ "x-forwarded-for": "1".repeat(80) })).length,
    ).toBeLessThanOrEqual(45);
  });
});

describe("userAgent", () => {
  it("trims and caps at 255 characters", () => {
    expect(userAgent(h({ "user-agent": "  Mozilla/5.0  " }))).toBe(
      "Mozilla/5.0",
    );
    expect(userAgent(h({ "user-agent": "x".repeat(400) }))?.length).toBe(255);
    expect(userAgent(h({}))).toBeNull();
  });
});
