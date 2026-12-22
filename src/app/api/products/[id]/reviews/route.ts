import type { NextRequest } from "next/server";

import { getReviews } from "@/lib/data/catalog";
import { reviewListSchema } from "@/lib/validation/catalog";

/** One page of published reviews: `?stars=4&page=2` (PLAN 8.1). */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/api/products/[id]/reviews">,
) {
  const search = request.nextUrl.searchParams;
  const parsed = reviewListSchema.safeParse({
    productId: (await params).id,
    stars: search.get("stars"),
    page: search.get("page") ?? 1,
  });
  if (!parsed.success) {
    return Response.json({ error: "Sản phẩm không hợp lệ." }, { status: 400 });
  }
  const { productId, stars, page } = parsed.data;
  return Response.json(await getReviews(productId, stars, page));
}
