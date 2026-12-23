import { Fragment } from "react";

import { describeChanges, type ChangeView } from "@/lib/domain/audit-view";
import type { FieldChanges } from "@/lib/domain/audit";

/** Changes shown without a click; a new product has a dozen and more. */
const OPEN_UP_TO = 3;

/** Before and after of every field an admin action changed. */
export function ChangeList({
  entity,
  changes,
}: {
  entity: string;
  changes: FieldChanges;
}) {
  const views = describeChanges(entity, changes);
  if (views.length === 0) return <span className="text-ink-2">Không có</span>;
  return (
    <details open={views.length <= OPEN_UP_TO}>
      <summary className="cursor-pointer py-1 text-xs text-ink-2 hover:text-ink pointer-coarse:py-2">
        {views.length} trường
      </summary>
      <dl className="mt-2 grid grid-cols-[minmax(6rem,10rem)_1fr] gap-x-4 gap-y-2">
        {views.map((view) => (
          <Fragment key={view.field}>
            <dt className="text-xs leading-5 text-ink-2" title={view.field}>
              {view.part ? (
                <span className="block font-mono break-all">{view.part}</span>
              ) : null}
              {view.label}
            </dt>
            <dd className="min-w-0 font-mono text-xs leading-5">
              <Side of={view.before} was />
              <Side of={view.after} />
            </dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}

/** The mark and the words say which side it is, not only the color. */
function Side({
  of: text,
  was = false,
}: {
  of: ChangeView["after"];
  was?: boolean;
}) {
  return (
    <p className="flex gap-2">
      <span aria-hidden className={was ? "text-danger-text" : "text-ok-text"}>
        {was ? "-" : "+"}
      </span>
      <span className="sr-only">{was ? "Trước:" : "Sau:"}</span>
      {text === null ? (
        <span className="text-ink-2">trống</span>
      ) : (
        <span className="max-h-60 min-w-0 overflow-y-auto break-words whitespace-pre-wrap">
          {text}
        </span>
      )}
    </p>
  );
}
