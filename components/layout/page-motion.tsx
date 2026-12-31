"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ORDER } from "./menu-links";

const SEARCH = "/search";

/** From left to right as in the menu. Whatever opens from a page lies to the right of all. */
const placeOf = (pathname: string) => {
  const place = ORDER.indexOf(pathname);
  return place === -1 ? ORDER.length : place;
};

/** Where a page comes in from. The search opens while the viewer types, so nothing moves then. */
function sideOf(from: string, to: string): number {
  if (from === SEARCH) return ORDER.includes(to) ? 0 : 40;
  if (to === SEARCH) return ORDER.includes(from) ? 0 : -40;
  return placeOf(to) >= placeOf(from) ? 40 : -40;
}

/** Slides a page in when another one opens: from the right for a later one, from the left on the way back. */
export function PageMotion({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const page = useRef<HTMLElement>(null);
  const last = useRef(pathname);

  useLayoutEffect(() => {
    if (last.current === pathname) return;
    const from = sideOf(last.current, pathname);
    last.current = pathname;
    if (from === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    page.current?.animate(
      [
        { translate: `${from}px`, opacity: 0 },
        { translate: "none", opacity: 1 },
      ],
      { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
    );
  }, [pathname]);

  return (
    <main ref={page} className="min-w-0 flex-1">
      {children}
    </main>
  );
}
