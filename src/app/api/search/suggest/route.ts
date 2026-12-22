import type { NextRequest } from "next/server";

import { getSuggestions } from "@/lib/data/catalog";
import type { SuggestionsDTO } from "@/lib/data/catalog-types";
import { suggestQuerySchema } from "@/lib/validation/catalog";

const EMPTY: SuggestionsDTO = { products: [], categories: [], asOf: 0 };

/** Autocomplete of the search box (PLAN 6.12): `?q=`, at least 2 characters. */
export async function GET(request: NextRequest) {
  const parsed = suggestQuerySchema.safeParse({
    q: request.nextUrl.searchParams.get("q"),
  });
  if (!parsed.success) return Response.json(EMPTY);
  return Response.json(await getSuggestions(parsed.data.q), {
    // Same words typed again within a minute come from the browser cache.
    headers: { "Cache-Control": "public, max-age=60" },
  });
}
