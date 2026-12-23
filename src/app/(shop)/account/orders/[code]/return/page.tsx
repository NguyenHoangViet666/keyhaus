import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { ReturnForm } from "@/components/after-sales/return-form";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { getReturnOptions } from "@/lib/data/after-sales";
import { getOrder, settleBeforeReading } from "@/lib/data/orders";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { RETURN_REFUSAL_MESSAGES } from "@/lib/domain/returns";
import { orderCodeSchema } from "@/lib/validation/orders";

export const metadata: Metadata = { title: "Yêu cầu đổi trả" };

type Props = PageProps<"/account/orders/[code]/return">;

export default function ReturnPage({ params }: Props) {
  return (
    <>
      <AccountHeading title="Yêu cầu đổi trả" />
      <Suspense fallback={<ReturnSkeleton />}>
        <Return params={params} />
      </Suspense>
    </>
  );
}

async function Return({ params }: Pick<Props, "params">) {
  const parsed = orderCodeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  const code = parsed.data;
  const user = await requireUser(`/account/orders/${code}/return`);
  const now = new Date();
  await settleBeforeReading(user.id, now);
  const [order, options] = await Promise.all([
    getOrder(user.id, code),
    getReturnOptions(user.id, code, now),
  ]);
  if (!order || !options) notFound();

  const left = new Map(
    options.lines.map((line) => [line.orderItemId, line.remaining]),
  );
  const units = options.lines.reduce((sum, line) => sum + line.remaining, 0);
  if (options.refusal || units === 0) {
    return (
      <EmptyState
        eyebrow={code}
        title="Không gửi được yêu cầu cho đơn này"
        description={
          options.refusal
            ? RETURN_REFUSAL_MESSAGES[options.refusal]
            : "Mọi sản phẩm trong đơn đã nằm trong yêu cầu đổi trả trước."
        }
        action={
          <>
            <Link
              href={`/account/orders/${code}`}
              className={buttonClasses({ variant: "secondary" })}
            >
              Về đơn hàng
            </Link>
            {units === 0 ? (
              <Link href="/account/returns" className={buttonClasses()}>
                Xem yêu cầu đổi trả
              </Link>
            ) : null}
          </>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2 text-sm leading-6">
        <Link
          href={`/account/orders/${code}`}
          className="inline-flex min-h-6 items-center gap-2 self-start underline-offset-4 hover:underline pointer-coarse:min-h-10"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span>
            Đơn <span className="font-mono tabular">{code}</span>
          </span>
        </Link>
        {options.deadline ? (
          <p className="text-ink-2">
            Gửi yêu cầu trước{" "}
            <span className="font-mono tabular">
              {formatDateTimeVN(new Date(options.deadline))}
            </span>
            .
          </p>
        ) : null}
      </div>
      <ReturnForm
        // Next.js keeps a page that was left: once a request is in, coming
        // back starts a new form.
        key={units}
        code={code}
        lines={order.items.map((item) => ({
          item,
          remaining: left.get(item.id) ?? 0,
        }))}
      />
    </div>
  );
}

/** The lines to pick from, the reasons, the note. */
function ReturnSkeleton() {
  return (
    <div aria-busy="true" className="flex max-w-3xl flex-col gap-8">
      <span className="sr-only">Đang tải biểu mẫu</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-5 w-64 max-w-full" />
      </div>
      <div className="border-t border-ink">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="flex gap-4 border-b border-rule py-4">
            <Skeleton className="size-16 shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-10 w-28 pointer-coarse:h-11" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3.5">
        <Skeleton className="h-5 w-16" />
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-5 w-40" />
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-28" />
      </div>
    </div>
  );
}
