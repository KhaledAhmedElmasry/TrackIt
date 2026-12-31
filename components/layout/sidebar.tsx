"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { SearchBar } from "@/components/search/search-bar";
import { Icon } from "@/components/ui/icon";
import { Marker, type Place, usePlace } from "./marker";
import { describeLink, type MenuLink, type MenuProps, NOTIFICATIONS, PAGES, SETTINGS } from "./menu-links";

/** The menu of a wide window: a panel of glass beside the page, with the search in it. */
export function Sidebar({ unread }: MenuProps) {
  const place = usePlace();
  return (
    <div className="fixed top-5 bottom-5 left-5 z-30 hidden w-[226px] flex-col overflow-y-auto glass rounded-panel px-3 pt-6 pb-3 no-bar md:flex">
      <Link href="/" className="mb-[22px] self-start rounded-item px-3">
        <Logo />
      </Link>
      <SearchBar />
      <nav aria-label="Main menu" className="mt-3 flex flex-1 flex-col gap-1">
        {[...PAGES, NOTIFICATIONS].map((link) => (
          <SidebarLink key={link.href} link={link} unread={unread} place={place} />
        ))}
        <div className="flex-1" />
        <SidebarLink link={SETTINGS} unread={unread} place={place} />
      </nav>
    </div>
  );
}

function SidebarLink({ link, unread, place }: { link: MenuLink; place: Place } & MenuProps) {
  const { current, label, badge } = describeLink(link, usePathname(), unread);
  return (
    <Link
      href={link.href}
      aria-current={current}
      aria-label={label}
      className="presses relative isolate flex h-[46px] shrink-0 items-center gap-3 rounded-control px-3.5 font-medium hover:not-aria-[current=page]:bg-text/8 aria-[current=page]:font-bold aria-[current=page]:text-deep"
    >
      {current && <Marker placeRef={place} className="rounded-control" />}
      <Icon name={link.icon} size={20} />
      {link.name}
      {badge && <span className="ml-auto animate-pop font-bold text-mark tabular-nums">{badge}</span>}
    </Link>
  );
}
