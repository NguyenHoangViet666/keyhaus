import Image from "next/image";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { ImageDTO } from "@/lib/data/catalog-types";

/** Grid tracks: 2, 3 then 4 columns (PLAN 10.2). */
export const CARD_SIZES =
  "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";

/**
 * Photo of a cell in a ruled grid. Hovering the card, which has to be the
 * `group`, swaps to the second photo (PLAN 10.2).
 */
export function CardPhoto({
  image,
  hoverImage,
  inStock,
  eager = false,
}: {
  image: ImageDTO | null;
  hoverImage: ImageDTO | null;
  inStock: boolean;
  /** Load the photo right away (first row of a listing). */
  eager?: boolean;
}) {
  return (
    <div
      data-flight-photo=""
      className="relative aspect-[4/3] overflow-hidden border-b border-rule bg-photo"
    >
      {image ? (
        <Image
          src={image.url}
          alt=""
          fill
          sizes={CARD_SIZES}
          loading={eager ? "eager" : "lazy"}
          className={cn(
            "object-contain transition-opacity duration-150",
            hoverImage && "group-hover:opacity-0",
          )}
        />
      ) : null}
      {hoverImage ? (
        <Image
          src={hoverImage.url}
          alt=""
          fill
          sizes={CARD_SIZES}
          className="object-contain opacity-0 transition-opacity duration-150 group-hover:opacity-100"
        />
      ) : null}
      {inStock ? null : (
        <Badge tone="solid" className="absolute top-2 left-2">
          Hết hàng
        </Badge>
      )}
    </div>
  );
}
