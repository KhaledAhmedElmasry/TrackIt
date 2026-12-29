"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { describeLink, MENU, type MenuProps, SETTINGS } from "./menu-links";

/** The menu of a phone, in reach of the thumb. */
export function BottomBar({ unread }: MenuProps) {
  const pathname = usePathname();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-safe md:hidden">
      <nav
        aria-label="Main menu"
        className="pointer-events-auto mx-auto mb-3 grid max-w-[480px] grid-cols-4 rounded-panel border border-line bg-deep p-1.5"
      >
        {[...MENU, SETTINGS].map((link) => {
          const { current, label, badge } = describeLink(link, pathname, unread);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={current}
              aria-label={label}
              className="flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-item text-xs aria-[current=page]:bg-main/14 aria-[current=page]:font-bold aria-[current=page]:text-main"
            >
              <span className="relative">
                <Icon name={link.icon} />
                {badge && (
                  <span className="absolute -top-2 left-3 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-main px-1 font-bold text-[11px] text-deep">
                    {badge}
                  </span>
                )}
              </span>
              {link.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
