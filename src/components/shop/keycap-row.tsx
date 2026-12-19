import { cn } from "@/lib/cn";

/** A row of keycaps spelling short text, e.g. "404" on the not-found page. */
export function KeycapRow({
  text,
  accentIndex,
  className,
}: {
  text: string;
  /** Which key gets the signal colour (like the orange Esc key). */
  accentIndex?: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("flex gap-2", className)}>
      {Array.from(text).map((char, index) => (
        <span
          key={`${char}-${index}`}
          className={cn(
            "inline-flex size-16 items-start justify-start rounded-xs border border-b-[6px] border-ink p-2 font-mono text-2xl leading-none font-semibold sm:size-20 sm:text-3xl",
            index === accentIndex
              ? "bg-signal text-signal-ink"
              : "bg-paper-2 text-ink",
          )}
        >
          {char}
        </span>
      ))}
    </div>
  );
}
