import { Skeleton } from "@/components/ui/skeleton";

/** Stand-in for a form while its data streams in (behind <Suspense>). */
export function FormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div aria-busy="true" aria-live="polite" className="flex flex-col gap-5">
      <span className="sr-only">Đang tải biểu mẫu</span>
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-10 w-full pointer-coarse:h-11" />
        </div>
      ))}
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
