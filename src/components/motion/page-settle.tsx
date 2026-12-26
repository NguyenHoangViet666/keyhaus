"use client";

import { usePathname } from "next/navigation";
import { Suspense, useLayoutEffect, useRef } from "react";

import { EASE_TRAVEL, motionAllowed } from "./motion";
import { photoInFlight } from "./photo-flight";

/**
 * A new page settles into place under the header. It is shown at once and
 * keeps loading meanwhile; nothing waits for the motion.
 */
export function PageSettle() {
  return (
    // The path of some pages is only known when they are asked for.
    <Suspense fallback={null}>
      <Settle />
    </Suspense>
  );
}

function Settle() {
  const pathname = usePathname();
  const last = useRef(pathname);

  useLayoutEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    // A photo flying in is motion enough, and would fade in with the page.
    if (!motionAllowed() || photoInFlight()) return;
    document
      .getElementById("main")
      ?.animate([{ opacity: 0, translate: "0 12px" }, {}], {
        duration: 220,
        easing: EASE_TRAVEL,
      });
  }, [pathname]);

  return null;
}
