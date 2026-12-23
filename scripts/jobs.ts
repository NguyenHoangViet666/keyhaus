import "./lib/load-env";

import { closeDb } from "@/lib/db/client";
import { deliverQueuedMails } from "@/lib/mail/transport";
import { settleDueOrders } from "@/lib/orders/settlement";

/**
 * `npm run jobs`: what nobody has triggered by opening a page (PLAN 6.5,
 * 6.11). Cancels unpaid VNPay orders past their deadline, closes orders
 * delivered 7 days ago, then sends the mails that are due in the outbox:
 * the only thing that tries a mail again when the mail server was down.
 *
 * Safe to run at any time and as often as wanted, also while the shop is
 * open. It runs outside of Next.js, so product pages show returned stock
 * when their cache entry expires, within minutes.
 */
async function main(): Promise<void> {
  const due = await settleDueOrders(new Date());
  // After the orders: their mails go out in the same run.
  const mails = await deliverQueuedMails();
  console.log(
    [
      `Đơn quá hạn thanh toán đã hủy: ${due.cancelled}`,
      `Đơn đã giao đủ 7 ngày đã chốt: ${due.completed}`,
      `Đơn chưa xử lý được: ${due.failed}`,
      `Email đã gửi: ${mails.sent}, còn chờ gửi lại: ${mails.waiting}, hỏng hẳn: ${mails.failed}`,
    ].join("\n"),
  );
  if (due.failed > 0) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(closeDb);
