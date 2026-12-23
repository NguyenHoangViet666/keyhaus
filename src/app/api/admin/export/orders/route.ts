import type { NextRequest } from "next/server";

import { adminActor } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { exportOrders } from "@/lib/data/admin/order-export";
import { readOrderFilters } from "@/lib/data/admin/orders";
import { withTransaction } from "@/lib/db/tx";
import { diffFields } from "@/lib/domain/audit";
import { vnDayKey } from "@/lib/domain/datetime";

/**
 * CSV of the orders the admin list shows with the same filters (PLAN Phase
 * 8). The file holds names, phones and addresses: admin only, and every
 * download is in the audit log.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const actor = await adminActor(ADMIN_ONLY, "/admin/orders");
  const filters = readOrderFilters(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  const now = new Date();
  await withTransaction((tx) =>
    audit(
      tx,
      actor,
      {
        action: "order.export",
        entityType: "order",
        entityId: "csv",
        changes: diffFields(
          null,
          Object.fromEntries(
            Object.entries(filters).filter(([, value]) => value),
          ),
        ),
      },
      now,
    ),
  );

  const lines = exportOrders(filters);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await lines.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    // The browser gave up: no more queries.
    async cancel() {
      await lines.return();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="don-hang-${vnDayKey(now)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
