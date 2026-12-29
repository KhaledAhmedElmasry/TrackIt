import type { IconName } from "@/components/ui/icon";

export interface MenuLink {
  name: string;
  href: string;
  icon: IconName;
}

export const SETTINGS: MenuLink = { name: "Settings", href: "/profile", icon: "settings" };

export const MENU: MenuLink[] = [
  { name: "Home", href: "/", icon: "home" },
  { name: "My lists", href: "/lists", icon: "lists" },
  { name: "Notifications", href: "/notifications", icon: "bell" },
];

export interface MenuProps {
  /** How many notifications are new. */
  unread: number;
}

/** What a link of the menu has to say about itself, for the viewer and for a screen reader. */
export function describeLink({ name, href }: MenuLink, pathname: string, unread: number) {
  const isHere = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const count = href === "/notifications" ? unread : 0;
  return {
    current: isHere ? ("page" as const) : undefined,
    label: count > 0 ? `${name}, ${count} new` : undefined,
    badge: count > 99 ? "99+" : count > 0 ? String(count) : null,
  };
}
