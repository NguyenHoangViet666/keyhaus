import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountHeading } from "@/components/account/account-heading";
import { AddressBook } from "@/components/addresses/address-book";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/dal";
import { hasWards, listAddresses } from "@/lib/data/addresses";

export const metadata: Metadata = { title: "Địa chỉ" };

export default function AddressesPage() {
  return (
    <>
      <AccountHeading
        title="Địa chỉ"
        description="Địa chỉ mặc định được chọn sẵn khi bạn đặt hàng."
      />
      <Suspense fallback={<ListSkeleton />}>
        <Addresses />
      </Suspense>
    </>
  );
}

async function Addresses() {
  const user = await requireUser("/account/addresses");
  const [addresses, offersWards] = await Promise.all([
    listAddresses(user.id),
    hasWards(),
  ]);
  return (
    <AddressBook
      addresses={addresses}
      context={{
        owner: {
          fullName: user.fullName,
          phone: user.phone ?? addresses[0]?.phone ?? null,
        },
        offersWards,
      }}
    />
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">Đang tải địa chỉ</span>
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-10 w-32 pointer-coarse:h-11" />
      </div>
      <div className="border-t border-ink">
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col gap-3 border-b border-rule py-5 sm:flex-row sm:justify-between sm:gap-6"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-60 max-w-full" />
              <Skeleton className="h-5 w-96 max-w-full" />
            </div>
            <Skeleton className="h-8 w-28 shrink-0 pointer-coarse:h-10" />
          </div>
        ))}
      </div>
    </div>
  );
}
