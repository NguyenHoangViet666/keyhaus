import Link from "next/link";

import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** A record that is not there, inside the admin frame. */
export function MissingRecord({
  title,
  back,
}: {
  title: string;
  back: { href: string; label: string };
}) {
  return (
    <EmptyState
      title={title}
      headingLevel="h1"
      description="Đường dẫn bị sai, hoặc bản ghi đã bị xóa."
      action={
        <Link
          href={back.href}
          className={buttonClasses({ variant: "secondary" })}
        >
          {back.label}
        </Link>
      }
    />
  );
}
