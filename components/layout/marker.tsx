"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";

/** Where the open page stands in a menu. The menu keeps it, so the mark knows where it comes from. */
export type Place = RefObject<{ x: number; y: number } | null>;

export const usePlace = (): Place => useRef(null);

/** The light mark behind the open page in a menu. It glides there from the page before. */
export function Marker({ placeRef, className }: { placeRef: Place; className: string }) {
  const mark = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const link = mark.current!.parentElement!;
    // From middle to middle, because the links of a phone are not all as wide
    const here = { x: link.offsetLeft + link.offsetWidth / 2, y: link.offsetTop };
    const from = placeRef.current ?? here;
    mark.current!.style.setProperty("--from-x", `${from.x - here.x}px`);
    mark.current!.style.setProperty("--from-y", `${from.y - here.y}px`);
    placeRef.current = here;
  }, [placeRef]);

  return <span ref={mark} data-marker className={`absolute inset-0 -z-10 animate-glide chosen ${className}`} />;
}
