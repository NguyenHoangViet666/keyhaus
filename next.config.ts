import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  cacheLife: {
    // Storefront reads (src/lib/data/catalog.ts). Admin actions refresh them
    // at once with updateTag; five minutes covers changes made outside the
    // app (seed, SQL, scheduled banners).
    catalog: { stale: 300, revalidate: 300, expire: 86_400 },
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
