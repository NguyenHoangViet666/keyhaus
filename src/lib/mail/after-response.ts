import "server-only";

import { after } from "next/server";

import { getEnv } from "@/lib/env";

import { deliverMails } from "./transport";

/**
 * Sends queued mails once the response has gone out, so nobody waits for
 * the mail server. Apart from transport.ts because `npm run jobs` uses that
 * one outside of Next.js.
 */
export function deliverAfterResponse(ids: ReadonlyArray<number>): void {
  if (ids.length === 0 || !getEnv().SMTP_HOST) return;
  after(() => deliverMails(ids));
}
