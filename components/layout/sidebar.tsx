"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Icon } from "@/components/ui/icon";
import { describeLink, MENU, type MenuLink, type MenuProps, SETTINGS } from "./menu-links";

/** The menu of a wide window, in a panel that floats beside the page. */
export function Sidebar({ unread }: MenuProps) {
  return (
    <div className="fixed top-[30px] bottom-[30px] left-4 z-30 hidden w-[202px] flex-col overflow-y-auto glass rounded-panel px-[11px] pt-[23px] pb-[15px] md:flex">
      <Link href="/" className="mb-[28px] self-start rounded-item pr-1 pl-[14px]">
        <Logo />
      </Link>
      <nav aria-label="Main menu" className="flex flex-1 flex-col gap-2">
        {MENU.map((link) => (
          <SidebarLink key={link.href} link={link} unread={unread} />
        ))}
        <div className="flex-1" />
        <SidebarLink link={SETTINGS} unread={unread} />
      </nav>
    </div>
  );
}

function SidebarLink({ link, unread }: { link: MenuLink } & MenuProps) {
  const { current, label, badge } = describeLink(link, usePathname(), unread);
  return (
    <Link
      href={link.href}
      aria-current={current}
      aria-label={label}
      className="group relative flex h-11 shrink-0 items-center gap-[11px] rounded-control pr-1.5 pl-[14px] font-medium transition-colors duration-[140ms] hover:not-aria-[current=page]:bg-text/8 aria-[current=page]:pressed aria-[current=page]:font-bold aria-[current=page]:text-main"
    >
      <span className="opacity-85 group-aria-[current=page]:opacity-100">
        <Icon name={link.icon} />
      </span>
      {link.name}
      {badge && (
        <span className="ml-auto flex h-[21px] min-w-[21px] items-center justify-center rounded-full bg-main px-1.5 font-bold text-deep text-xs">
          {badge}
        </span>
      )}
    </Link>
  );
}
