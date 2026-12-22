import { Fragment } from "react";

import { highlightSegments } from "@/lib/domain/highlight";

/** Text with the searched words underlined in the accent colour. */
export function Highlight({ text, query }: { text: string; query?: string }) {
  if (!query) return text;
  return highlightSegments(text, query).map((segment, index) =>
    segment.match ? (
      <mark
        key={index}
        className="bg-transparent text-inherit underline decoration-signal decoration-2 underline-offset-3"
      >
        {segment.text}
      </mark>
    ) : (
      <Fragment key={index}>{segment.text}</Fragment>
    ),
  );
}
