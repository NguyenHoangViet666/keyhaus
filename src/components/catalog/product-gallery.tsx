"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { useLanding } from "@/components/motion/photo-flight";
import { cn } from "@/lib/cn";
import type { ImageDTO } from "@/lib/data/catalog-types";

const MAIN_SIZES = "(min-width: 1024px) 55vw, 100vw";
const SWIPE_DISTANCE = 40;
const ZOOM = 2;

/** Desktop only: on a phone they would cover the photo, and swiping works. */
const arrowClass =
  "absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center border border-photo-ink bg-photo text-photo-ink opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 lg:inline-flex";

/**
 * Product photos: thumbnails, zoom under the mouse on desktop, swipe on touch
 * screens (PLAN 8.1). The parent decides which photo is shown, because
 * choosing a variant changes it too.
 */
export function ProductGallery({
  productId,
  images,
  index,
  onIndexChange,
  productName,
}: {
  productId: number;
  images: ReadonlyArray<ImageDTO>;
  index: number;
  onIndexChange: (index: number) => void;
  productName: string;
}) {
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const image = images[index] ?? images[0];
  const frame = useRef<HTMLDivElement>(null);
  useLanding(frame, productId);

  // Which way the shown photo came from: 0 for the first one, which stays put.
  const [shown, setShown] = useState({ index, from: 0 });
  if (shown.index !== index) {
    const last = images.length - 1;
    const wrapped =
      last > 1 &&
      Math.min(shown.index, index) === 0 &&
      Math.max(shown.index, index) === last;
    const forward = index > shown.index !== wrapped;
    setShown({ index, from: forward ? 1 : -1 });
  }

  if (!image) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center border border-rule bg-paper-2 text-sm text-ink-2">
        Chưa có ảnh sản phẩm
      </div>
    );
  }

  const many = images.length > 1;
  const move = (step: number) => {
    setZoom(null);
    onIndexChange((index + step + images.length) % images.length);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    setZoom({
      x: ((event.clientX - box.left) / box.width) * 100,
      y: ((event.clientY - box.top) / box.height) * 100,
    });
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    start.current = null;
    if (!from || !many) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) {
      move(dx < 0 ? 1 : -1);
    }
  };

  return (
    <section aria-label="Ảnh sản phẩm" className="flex flex-col gap-3">
      <div className="group relative border border-rule bg-photo">
        <div
          ref={frame}
          className="relative aspect-[4/3] cursor-crosshair touch-pan-y overflow-hidden"
          onPointerDown={(event) => {
            if (event.pointerType !== "mouse") {
              start.current = { x: event.clientX, y: event.clientY };
            }
          }}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            start.current = null;
          }}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setZoom(null)}
        >
          <Image
            key={image.url}
            src={image.url}
            alt={image.alt || productName}
            fill
            sizes={MAIN_SIZES}
            loading="eager"
            fetchPriority="high"
            draggable={false}
            className={cn(
              "object-contain select-none",
              shown.from !== 0 && "animate-photo-in",
            )}
            style={
              zoom
                ? {
                    transform: `scale(${ZOOM})`,
                    transformOrigin: `${zoom.x}% ${zoom.y}%`,
                  }
                : ({ "--from": `${shown.from * 32}px` } as CSSProperties)
            }
          />
        </div>
        {many ? (
          <>
            <button
              type="button"
              aria-label="Ảnh trước"
              onClick={() => move(-1)}
              className={cn(arrowClass, "left-0 border-l-0")}
            >
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Ảnh sau"
              onClick={() => move(1)}
              className={cn(arrowClass, "right-0 border-r-0")}
            >
              <ChevronRight aria-hidden className="size-5" />
            </button>
            <p
              aria-live="polite"
              className="absolute right-2 bottom-2 bg-photo px-1.5 font-mono text-xs text-photo-ink tabular"
            >
              <span className="sr-only">Ảnh </span>
              {index + 1}/{images.length}
            </p>
          </>
        ) : null}
      </div>
      {many ? (
        <ul className="grid grid-cols-5 gap-2 sm:grid-cols-6">
          {images.map((item, position) => (
            <li key={item.url}>
              <button
                type="button"
                aria-label={`Xem ảnh ${position + 1}: ${item.alt || productName}`}
                aria-current={position === index}
                onClick={() => {
                  setZoom(null);
                  onIndexChange(position);
                }}
                className={cn(
                  "relative block aspect-[4/3] w-full border bg-photo transition-colors duration-150",
                  position === index
                    ? "border-ink outline outline-ink"
                    : "border-rule hover:border-ink",
                )}
              >
                <Image
                  src={item.url}
                  alt=""
                  fill
                  sizes="120px"
                  className="object-contain"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
