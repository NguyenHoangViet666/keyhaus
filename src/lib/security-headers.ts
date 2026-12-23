/**
 * Security headers of every response (PLAN Phase 9, 13). Pure, and imported
 * by next.config.ts, so it reads no environment itself and has no
 * `server-only`.
 *
 * Next.js writes the result of `headers()` into the build. Changing APP_URL
 * or VNPAY_URL therefore needs a new `npm run build`.
 */

export type SecurityHeader = { key: string; value: string };

export type SecurityOptions = {
  /** `next dev`: React needs eval, hot reload needs a web socket. */
  dev: boolean;
  /** Public address of the shop. */
  appUrl: string | undefined;
  /** Payment page of VNPay. */
  vnpayUrl: string | undefined;
};

const DEFAULT_VNPAY_ORIGIN = "https://sandbox.vnpayment.vn";

function originOf(url: string | undefined): string | null {
  if (!url || !URL.canParse(url)) return null;
  const { origin, protocol } = new URL(url);
  return protocol === "https:" ? origin : null;
}

/** Served over https in production: only then may browsers insist on it. */
const isSecureSite = ({ dev, appUrl }: SecurityOptions): boolean =>
  !dev && originOf(appUrl) !== null;

/**
 * Scripts: 'unsafe-inline' has to stay. Pages are prerendered (Cache
 * Components) and Next.js streams its data in inline scripts that differ per
 * request, so there is neither a nonce nor a fixed hash to list; see
 * DECISIONS.md. What is still blocked: scripts, frames, styles and requests
 * of any other site, inline event handlers (`onerror=`), eval, plugins,
 * <base>, forms that post elsewhere, and being framed.
 */
export function contentSecurityPolicy(options: SecurityOptions): string {
  const { dev, vnpayUrl } = options;
  const directives: Array<readonly [string, ...string[]]> = [
    ["default-src", "'self'"],
    [
      "script-src",
      "'self'",
      "'unsafe-inline'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    ["script-src-attr", "'none'"],
    ["style-src", "'self'", "'unsafe-inline'"],
    ["img-src", "'self'", "data:", "blob:"],
    ["font-src", "'self'"],
    ["connect-src", "'self'", ...(dev ? ["ws:"] : [])],
    ["frame-src", "'self'"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    // Paying before the page has hydrated is a real form post, and browsers
    // apply this rule to the redirect to VNPay that answers it.
    ["form-action", "'self'", originOf(vnpayUrl) ?? DEFAULT_VNPAY_ORIGIN],
    ["frame-ancestors", "'none'"],
  ];
  return [
    ...directives.map((parts) => parts.join(" ")),
    ...(isSecureSite(options) ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function securityHeaders(options: SecurityOptions): SecurityHeader[] {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    },
    ...(isSecureSite(options)
      ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
      : []),
  ];
}

/**
 * Value of `headers()` in next.config.ts. Uploaded images are left out of the
 * page policy: their route sends a much stricter one of its own.
 */
export function headerRules(options: SecurityOptions) {
  return [
    { source: "/:path*", headers: securityHeaders(options) },
    {
      source: "/((?!api/uploads/).*)",
      headers: [
        {
          key: "Content-Security-Policy",
          value: contentSecurityPolicy(options),
        },
      ],
    },
  ];
}
