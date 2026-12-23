import { Skeleton } from "@/components/ui/skeleton";

/** Shown while a page checks who is asking and reads its data. */
export function AdminSkeleton() {
  return (
    <div aria-busy="true" className="flex w-full flex-col gap-6">
      <span className="sr-only">Đang tải trang</span>
      <div className="flex flex-col gap-3 border-b border-rule pb-5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-64" />
      </div>
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
