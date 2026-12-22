import type { MetadataRoute } from "next";

import { getEnv } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Personal, transactional or endless pages.
      disallow: [
        "/account",
        "/admin",
        "/api/",
        "/cart",
        "/checkout",
        "/compare",
        "/dev/",
      ],
    },
    sitemap: new URL("/sitemap.xml", getEnv().APP_URL).href,
  };
}
