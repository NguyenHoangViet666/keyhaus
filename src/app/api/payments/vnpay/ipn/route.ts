import { connection, type NextRequest } from "next/server";

import { publishAfterResponse } from "@/lib/orders/publish";
import { settlePayment, type SettleResult } from "@/lib/orders/settlement";
import { verifyReturn, vnpayConfig } from "@/lib/payments/vnpay";

/**
 * VNPay's server reports a payment here (PLAN 6.11). The only place where an
 * order gets paid outside of the mock mode. VNPay repeats the call until it
 * reads an answer it understands, so handling it twice must change nothing.
 */

const ANSWERS: Record<
  SettleResult["outcome"],
  { RspCode: string; Message: string }
> = {
  done: { RspCode: "00", Message: "Confirm Success" },
  unknown_payment: { RspCode: "01", Message: "Order not found" },
  already_handled: { RspCode: "02", Message: "Order already confirmed" },
  wrong_amount: { RspCode: "04", Message: "Invalid amount" },
};

export async function GET(request: NextRequest): Promise<Response> {
  // Without this the build runs the route once and, when VNPay is not
  // configured there, serves that 404 forever: payments would get lost.
  await connection();
  const config = vnpayConfig();
  // Mock mode: there is no secret to check anything against.
  if (!config) return new Response(null, { status: 404 });

  const report = verifyReturn(request.nextUrl.searchParams, config);
  if (!report.valid) {
    return Response.json({ RspCode: "97", Message: "Invalid signature" });
  }
  try {
    const { outcome, effects } = await settlePayment(
      { ...report, provider: "vnpay" },
      new Date(),
    );
    publishAfterResponse(effects);
    if (outcome === "wrong_amount" || outcome === "unknown_payment") {
      console.warn(`[vnpay] IPN ${report.txnRef}: ${outcome}`);
    }
    return Response.json(ANSWERS[outcome]);
  } catch (error) {
    const reason = error instanceof Error ? error.name : "unknown error";
    console.error(`[vnpay] IPN ${report.txnRef} failed: ${reason}`);
    // VNPay sends it again later.
    return Response.json({ RspCode: "99", Message: "Unknown error" });
  }
}
