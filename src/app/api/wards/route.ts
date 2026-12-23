import type { NextRequest } from "next/server";

import { listWards } from "@/lib/data/addresses";
import { isProvinceCode } from "@/lib/geo/provinces";

/** Ward names for the address form (PLAN 6.8). Public data. */
export async function GET(request: NextRequest): Promise<Response> {
  const province = request.nextUrl.searchParams.get("province") ?? "";
  if (!isProvinceCode(province)) {
    return Response.json({ wards: [] }, { status: 400 });
  }
  return Response.json({ wards: await listWards(province) });
}
