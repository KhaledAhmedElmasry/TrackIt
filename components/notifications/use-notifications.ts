"use client";

import { useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { UNREAD_URL } from "@/components/layout/use-unread-count";
import { cacheKey, loadCached, setCached, useCachedFetch } from "@/lib/client/cache";

const URL = "/api/notifications";

export interface Notification {
  _id: string;
  title: string;
  message: string;
  link: string | null;
  type: "new_episode" | "system";
  read: boolean;
  createdAt: string;
}

/** The newest ones, and how many are unread among all of them. */
interface Inbox {
  notifications: Notification[];
  unreadCount: number;
}

const countUnread = (notifications: Notification[]) => notifications.filter(({ read }) => !read).length;

/**
 * The notifications, and what can be done with them. Everything shows at once, here and
 * in the menu, and goes back when it could not be saved.
 */
export function useNotifications() {
  const { user } = useAuth();
  const userId = user?.id;
  const { data: inbox, problem, refresh } = useCachedFetch<Inbox>(userId ? URL : null, userId);
  const [isUnsaved, setIsUnsaved] = useState(false);
  const saving = useRef(0);

  const change = async (method: "POST" | "DELETE", body: object, after: Inbox) => {
    if (!userId || !inbox) return;
    const show = (next: Inbox) => {
      setCached(cacheKey(userId, URL), next);
      setCached(cacheKey(userId, UNREAD_URL), { unreadCount: next.unreadCount });
    };
    show(after);
    setIsUnsaved(false);
    saving.current += 1;

    // It is also sent when the page is closed right after the press
    const isSaved = await fetch(URL, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).then(
      ({ ok }) => ok,
      () => false
    );
    if (!isSaved) {
      show(inbox);
      setIsUnsaved(true);
    }
    // An answer from between two presses would bring back what the second one took away
    saving.current -= 1;
    if (saving.current === 0) await Promise.all([refresh(), loadCached(userId, UNREAD_URL)]);
  };

  const markRead = (id: string) => {
    if (!inbox?.notifications.some(({ _id, read }) => _id === id && !read)) return;
    const notifications = inbox.notifications.map((one) => (one._id === id ? { ...one, read: true } : one));
    void change("POST", { id }, { notifications, unreadCount: Math.max(0, inbox.unreadCount - 1) });
  };

  const markAllRead = () => {
    if (!inbox) return;
    const notifications = inbox.notifications.map((one) => ({ ...one, read: true }));
    void change("POST", {}, { notifications, unreadCount: 0 });
  };

  const remove = (ids: string[]) => {
    if (!inbox) return;
    const isGone = ({ _id }: Notification) => ids.includes(_id);
    const unreadGone = countUnread(inbox.notifications.filter(isGone));
    void change(
      "DELETE",
      { ids },
      {
        notifications: inbox.notifications.filter((one) => !isGone(one)),
        unreadCount: Math.max(0, inbox.unreadCount - unreadGone),
      }
    );
  };

  /** Also the older ones, which are not listed. */
  const removeAll = () => void change("DELETE", { all: true }, { notifications: [], unreadCount: 0 });

  return { inbox, problem, isUnsaved, refresh, markRead, markAllRead, remove, removeAll };
}
