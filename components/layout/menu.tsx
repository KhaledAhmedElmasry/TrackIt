"use client";

import { SearchAddress } from "@/components/search/search-bar";
import { BottomBar } from "./bottom-bar";
import { PhoneTop } from "./phone-top";
import { Sidebar } from "./sidebar";
import { useUnreadCount } from "./use-unread-count";

/** The menus of a wide window and of a phone. The width of the window decides which one is seen. */
export function Menu() {
  const unread = useUnreadCount();
  return (
    <>
      <SearchAddress />
      <Sidebar unread={unread} />
      <BottomBar />
      <PhoneTop unread={unread} />
    </>
  );
}
