import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { listOutboxEmails } from "@/lib/data/dev-mailbox";
import { formatDateTimeVN } from "@/lib/domain/datetime";

import { devOnly } from "../dev-only";
import { MailStatusBadge } from "./status-badge";

export const metadata: Metadata = {
  title: "Hộp thư dev",
};

/**
 * Every mail the app "sent" while SMTP is not configured (PLAN 2.1, 4).
 * Development only: the /dev layout returns 404 in production.
 */
export default function DevMailboxPage() {
  devOnly();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 lg:px-6">
      <header className="flex flex-col gap-2 border-b border-ink pb-5">
        <p className="eyebrow text-ink-2">Chỉ có ở bản dev · outbox_emails</p>
        <h1 className="text-3xl leading-tight">Hộp thư dev</h1>
        <p className="max-w-2xl text-sm leading-6 text-ink-2">
          Khi để trống SMTP_HOST, thư không gửi đi mà nằm ở đây. 50 thư mới
          nhất, mới nhất ở trên. Tải lại trang để thấy thư vừa gửi.
        </p>
      </header>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <MailList />
      </Suspense>
    </div>
  );
}

async function MailList() {
  devOnly();
  const emails = await listOutboxEmails(50);
  if (emails.length === 0) {
    return (
      <EmptyState
        eyebrow="0 thư"
        title="Chưa có thư nào"
        description="Thử chức năng quên mật khẩu, thư đặt lại sẽ hiện ở đây."
        action={
          <Link
            href="/forgot-password"
            className="text-sm font-medium underline underline-offset-4"
          >
            Mở trang quên mật khẩu
          </Link>
        }
      />
    );
  }
  return (
    <Table label="Danh sách thư">
      <TableHead>
        <TableRow>
          <TableHeaderCell>Thời gian</TableHeaderCell>
          <TableHeaderCell>Gửi tới</TableHeaderCell>
          <TableHeaderCell>Tiêu đề</TableHeaderCell>
          <TableHeaderCell>Trạng thái</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {emails.map((email) => (
          <TableRow key={email.id}>
            <TableCell className="font-mono whitespace-nowrap tabular">
              {formatDateTimeVN(email.createdAt)}
            </TableCell>
            <TableCell className="font-mono">{email.to}</TableCell>
            <TableCell>
              <Link
                href={`/dev/mailbox/${email.id}`}
                className="font-medium underline underline-offset-4 hover:no-underline"
              >
                {email.subject}
              </Link>
            </TableCell>
            <TableCell>
              <MailStatusBadge status={email.status} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
