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
      <Skeleton className="h-10 w-40 self-end" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
  );
}
