import type { NextRequest } from "next/server";

import { getCards } from "@/lib/data/catalog";
import { RECENTLY_VIEWED_MAX } from "@/lib/ui/stored-list";
import { parseIdList } from "@/lib/validation/catalog";

/** Cards of recently viewed products: `?ids=3,1,7`, in that order. */
export async function GET(request: NextRequest) {
  const ids = parseIdList(
    request.nextUrl.searchParams.getAll("ids"),
    RECENTLY_VIEWED_MAX,
  );
  return Response.json(await getCards(ids));
}
