"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { SearchBar } from "@/components/search/search-bar";
import { Icon } from "@/components/ui/icon";
import { BackButton } from "./back-button";
import { describeLink, type MenuLink, type MenuProps, NOTIFICATIONS, PAGES, SETTINGS } from "./menu-links";

/** At the top of a page on a phone. The page of a title has its own, on its picture. */
export function PhoneTop({ unread }: MenuProps) {
  const pathname = usePathname();
  if (pathname.startsWith("/title/")) return null;

  if (pathname === "/search")
    return (
      <Row>
        <SearchBar />
      </Row>
    );
  if (!PAGES.some(({ href }) => href === pathname))
    return (
      <Row>
        <BackButton />
      </Row>
    );

  const corner = (
    <div className="flex gap-2">
      <CornerLink link={NOTIFICATIONS} unread={unread} />
      <CornerLink link={SETTINGS} unread={unread} />
    </div>
  );
  if (pathname !== "/") {
    return (
      <div className="pt-safe md:hidden">
        {/* On the line of the title */}
        <div className="absolute right-4 z-10 mt-5">{corner}</div>
      </div>
    );
  }
  return (
    <Row>
      <Link href="/" className="flex min-h-11 items-center rounded-item">
        <Logo />
      </Link>
      {corner}
    </Row>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="pt-safe md:hidden">
    <div className="flex items-center justify-between pt-4">{children}</div>
  </div>
);

function CornerLink({ link, unread }: { link: MenuLink } & MenuProps) {
  const { label, badge } = describeLink(link, "", unread);
  return (
    <Link
      href={link.href}
      aria-label={label ?? link.name}
      className="presses relative flex size-11 items-center justify-center glass rounded-full"
    >
      <Icon name={link.icon} size={20} />
      {badge && (
        <span className="-top-1 -right-0.5 absolute flex h-5 min-w-5 items-center justify-center animate-pop chosen rounded-full px-1 text-mark leading-none">
          {badge}
        </span>
      )}
    </Link>
  );
}
