import { cn } from "@/lib/cn";

/**
 * A row of keycaps spelling short text, e.g. "404" on the not-found page. They
 * drop onto the plate one by one and can be pressed.
 */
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
          style={{ animationDelay: `${index * 110}ms` }}
          className={cn(
            "keycap inline-flex w-16 animate-key-drop items-start justify-start rounded-xs border border-ink p-2 font-mono text-2xl leading-none font-semibold [--cap:6px] [--key:4rem] sm:w-20 sm:text-3xl sm:[--key:5rem]",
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
