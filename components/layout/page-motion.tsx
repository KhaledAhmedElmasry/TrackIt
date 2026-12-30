"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { MENU, SETTINGS } from "./menu-links";

const ORDER = [...MENU, SETTINGS].map(({ href }) => href);
/** From left to right as in the menu. Whatever opens from a page lies to the right of all. */
const placeOf = (pathname: string) => {
  const place = ORDER.indexOf(pathname);
  return place === -1 ? ORDER.length : place;
};

/** Slides a page in when another one opens: from the right for a later one, from the left on the way back. */
export function PageMotion({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const page = useRef<HTMLElement>(null);
  const last = useRef(pathname);

  useLayoutEffect(() => {
    if (last.current === pathname) return;
    const from = placeOf(pathname) >= placeOf(last.current) ? 40 : -40;
    last.current = pathname;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    page.current?.animate(
      [
        { transform: `translateX(${from}px)`, opacity: 0.3 },
        { transform: "none", opacity: 1 },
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
