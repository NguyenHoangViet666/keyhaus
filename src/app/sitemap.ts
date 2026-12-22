import type { MetadataRoute } from "next";

import {
  brandHref,
  categoryHref,
  productHref,
} from "@/components/shop/nav-data";
import { getSitemapEntries } from "@/lib/data/catalog";
import { getEnv } from "@/lib/env";

/** Public pages for search engines; reads the cached catalog. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const absolute = (path: string) => new URL(path, getEnv().APP_URL).href;
  const { categories, brands, products } = await getSitemapEntries();
  const entry = (href: string, updatedAt: number) => ({
    url: absolute(href),
    lastModified: new Date(updatedAt),
  });
  return [
    { url: absolute("/") },
    { url: absolute("/flash-sale") },
    ...categories.map((item) => entry(categoryHref(item.slug), item.updatedAt)),
    ...brands.map((item) => entry(brandHref(item.slug), item.updatedAt)),
    ...products.map((item) => entry(productHref(item.slug), item.updatedAt)),
  ];
}
