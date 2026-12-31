"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { Marker, usePlace } from "./marker";
import { describeLink, PAGES } from "./menu-links";

/** The menu of a phone, in reach of the thumb: the pages, and the search beside them. */
export function BottomBar() {
  const pathname = usePathname();
  const place = usePlace();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-safe md:hidden">
      {/* The page fades out under the menu, and under the clock of an installed site */}
      <div className="-top-10 -z-10 absolute inset-x-0 bottom-0 bg-linear-to-t from-40% from-background to-transparent" />
      <div className="fixed inset-x-0 top-0 h-[env(safe-area-inset-top,0px)] bg-background/85" />
      <nav aria-label="Main menu" className="mx-auto mb-3 flex max-w-[440px] gap-3 *:pointer-events-auto">
        <div className="grid min-w-0 flex-1 grid-cols-[1fr_1fr_1.25fr] glass-thick rounded-full p-1">
          {PAGES.map((link) => {
            const { current } = describeLink(link, pathname);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current}
                className="presses relative isolate flex h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-center font-medium text-mark leading-[1.15] aria-[current=page]:font-bold aria-[current=page]:text-deep"
              >
                {current && <Marker placeRef={place} className="rounded-full" />}
                <Icon name={link.icon} size={20} />
                {link.name}
              </Link>
            );
          })}
        </div>
        <Link
          href="/search"
          aria-label="Search"
          aria-current={pathname === "/search" ? "page" : undefined}
          className="presses flex size-[62px] shrink-0 items-center justify-center glass-thick rounded-full aria-[current=page]:chosen"
        >
          <Icon name="search" />
        </Link>
      </nav>
    </div>
  );
}
