import type { NextConfig } from "next";

import { headerRules } from "./src/lib/security-headers";

// Room for one image plus the rest of the form. Every Server Action accepts
// bodies of this size, so it stays close to what an upload really needs. A
// missing or wrong UPLOAD_MAX_MB is reported by src/lib/env.ts.
const uploadMb = Math.min(20, Number(process.env.UPLOAD_MAX_MB) || 2);
const bodyLimit = `${Math.ceil(uploadMb) + 1}mb` as const;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  cacheLife: {
    // Storefront reads (src/lib/data/catalog.ts). Admin actions refresh them
    // at once with updateTag; five minutes covers changes made outside the
    // app (seed, SQL, scheduled banners).
    catalog: { stale: 300, revalidate: 300, expire: 86_400 },
  },
  poweredByHeader: false,
  headers: () =>
    headerRules({
      dev: process.env.NODE_ENV !== "production",
      appUrl: process.env.APP_URL,
      vnpayUrl: process.env.VNPAY_URL,
    }),
  experimental: {
    serverActions: { bodySizeLimit: bodyLimit },
    // proxy.ts sees admin requests first and buffers their body.
    proxyClientMaxBodySize: bodyLimit,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
