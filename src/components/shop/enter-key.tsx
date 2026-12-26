import { CornerDownLeft } from "lucide-react";

/** The Enter key that sent the order: it lands, goes down and stays lit. */
export function EnterKey() {
  return (
    <span aria-hidden className="animate-key-drop">
      <span className="keycap flex w-24 keycap-enter items-start justify-between rounded-xs border border-ink px-2 pt-1.5 font-mono text-xs leading-none font-semibold [--cap:6px] [--key:3.5rem]">
        enter
        <CornerDownLeft className="size-5 self-center" />
      </span>
    </span>
  );
}
