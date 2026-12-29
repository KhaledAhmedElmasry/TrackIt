"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { useCachedFetch } from "@/lib/client/cache";

/** Where the number of new notifications is cached, for a page that changes it. */
export const UNREAD_URL = "/api/notifications?countOnly=1";

/** How many notifications are new. It is asked for again on every page that is opened. */
export function useUnreadCount(): number {
  const { user } = useAuth();
  const pathname = usePathname();
  const { data, refresh } = useCachedFetch<{ unreadCount: number }>(user ? UNREAD_URL : null, user?.id);

  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);

  return data?.unreadCount ?? 0;
}
