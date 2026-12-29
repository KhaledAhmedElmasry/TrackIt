"use client";

import { BottomBar } from "./bottom-bar";
import { Sidebar } from "./sidebar";
import { useUnreadCount } from "./use-unread-count";

/** Both menus. The width of the window decides which one is seen. */
export function Menu() {
  const unread = useUnreadCount();
  return (
    <>
      <Sidebar unread={unread} />
      <BottomBar unread={unread} />
    </>
  );
}
