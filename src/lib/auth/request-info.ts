/**
 * Client IP and user agent for sessions and `login_attempts` (PLAN 5.1, 7.3).
 * Pure: takes a `Headers`-like object so tests and the proxy can use it.
 */

type HeaderSource = Pick<Headers, "get">;

const MAX_IP_LENGTH = 45;
const MAX_USER_AGENT_LENGTH = 255;

export const UNKNOWN_IP = "unknown";

function cleanIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let ip = raw.trim();
  // "[2001:db8::1]:443" or "203.0.113.7:51234" from some proxies.
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  if (bracketed?.[1]) ip = bracketed[1];
  else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip))
    ip = ip.slice(0, ip.lastIndexOf(":"));
  // IPv4 seen through an IPv6 socket: "::ffff:127.0.0.1".
  if (/^::ffff:\d{1,3}(?:\.\d{1,3}){3}$/i.test(ip)) ip = ip.slice(7);
  if (ip === "" || !/^[0-9A-Fa-f:.]+$/.test(ip)) return null;
  return ip.slice(0, MAX_IP_LENGTH);
}

/**
 * The address of the client as seen by the nearest proxy.
 *
 * Uses the right-most `X-Forwarded-For` entry: a reverse proxy appends the
 * address it actually saw, while entries further left come from the client
 * and can be forged. Next.js fills `X-Forwarded-For` with the socket address
 * when no proxy set it. Falls back to `X-Real-IP`, then "unknown".
 */
export function clientIp(headers: HeaderSource): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const entries = forwarded.split(",");
    const nearest = cleanIp(entries[entries.length - 1]);
    if (nearest) return nearest;
  }
  return cleanIp(headers.get("x-real-ip")) ?? UNKNOWN_IP;
}

/** User agent cut to the column size, or null. */
export function userAgent(headers: HeaderSource): string | null {
  const value = headers.get("user-agent")?.trim();
  return value ? value.slice(0, MAX_USER_AGENT_LENGTH) : null;
}
