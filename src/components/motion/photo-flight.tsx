"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type RefObject,
} from "react";

import type { ImageDTO } from "@/lib/data/catalog-types";

import { EASE_TRAVEL, motionAllowed } from "./motion";

/*
 * The photo of a clicked card flies to the gallery of the product page.
 *
 * Not a view transition: React holds back the next change of the page until
 * one is over, so the product would arrive later than without any motion.
 * Here the photo of the new page starts at the place of the old one, and the
 * page goes on loading under it.
 */

type Flight = {
  productId: number;
  image: ImageDTO;
  /** Where the photo was in the window. */
  from: DOMRect;
  clickedAt: number;
  /** Set by the first photo that lands; a later one joins in at that time. */
  startedAt?: number;
};

const FLIGHT_MS = 380;
/** A click that led nowhere within this time is forgotten. */
const LONGEST_WAIT_MS = 5000;

let current: Flight | null = null;

/** The photo on its way right now, for a page that just appeared. */
function incoming(): Flight | null {
  if (!current) return null;
  const now = performance.now();
  const over =
    current.startedAt === undefined
      ? now - current.clickedAt > LONGEST_WAIT_MS
      : now - current.startedAt > FLIGHT_MS;
  return over ? null : current;
}

export const photoInFlight = (): boolean => incoming() !== null;

/**
 * Link of a card to its product page. The photo is the `data-flight-photo` of
 * the same `<article>`. The page is fetched when the pointer or
 * the focus arrives, so it is usually there by the time of the click.
 */
export function FlightLink({
  productId,
  image,
  ...props
}: ComponentProps<typeof Link> & {
  productId: number;
  image: ImageDTO | null;
}) {
  const [likely, setLikely] = useState(false);
  const expect = () => setLikely(true);

  const depart = (event: MouseEvent<HTMLAnchorElement>) => {
    const photo = event.currentTarget
      .closest("article")
      ?.querySelector("[data-flight-photo]");
    if (!image || !photo) return;
    current = {
      productId,
      image,
      from: photo.getBoundingClientRect(),
      clickedAt: performance.now(),
    };
  };

  return (
    <Link
      {...props}
      prefetch={likely ? true : null}
      onPointerEnter={expect}
      onPointerDown={expect}
      onFocus={expect}
      onClick={depart}
    />
  );
}

/** Lets an element take over the flight of this product when it appears. */
export function useLanding(
  ref: RefObject<HTMLElement | null>,
  productId: number | undefined,
) {
  useLayoutEffect(() => {
    const flight = incoming();
    const element = ref.current;
    if (!element || !flight || flight.productId !== productId) return;
    if (!motionAllowed()) return;

    const to = element.getBoundingClientRect();
    if (to.width === 0) return;
    // The router has not scrolled to the top of the new page yet.
    const x = flight.from.left - to.left;
    const y = flight.from.top - (to.top + window.scrollY);
    const scale = flight.from.width / to.width;
    const style = { transformOrigin: "0 0", zIndex: 20 };

    const now = performance.now();
    flight.startedAt ??= now;
    const animation = element.animate(
      [
        { ...style, transform: `translate(${x}px, ${y}px) scale(${scale})` },
        { ...style, transform: "none" },
      ],
      { duration: FLIGHT_MS, easing: EASE_TRAVEL },
    );
    animation.currentTime = now - flight.startedAt;
    return () => animation.cancel();
  }, [ref, productId]);
}

/**
 * In the skeleton of the product page: the photo that was clicked, already in
 * its place while the rest is still loading.
 */
export function LandingPhoto({ sizes }: { sizes: string }) {
  const [flight] = useState(incoming);
  const ref = useRef<HTMLDivElement>(null);
  useLanding(ref, flight?.productId);
  if (!flight) return null;
  return (
    <div ref={ref} className="absolute inset-0 bg-photo">
      <Image
        src={flight.image.url}
        alt=""
        fill
        sizes={sizes}
        className="object-contain"
      />
    </div>
  );
}
