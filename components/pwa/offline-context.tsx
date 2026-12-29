"use client";

import { createContext, type ReactNode, use, useMemo, useSyncExternalStore } from "react";
import { Notice } from "@/components/ui/notice";

const OfflineContext = createContext({ isOffline: false });

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

/** Knows whether there is a connection, so buttons that save something can be turned off. */
export function OfflineProvider({ children }: { children: ReactNode }) {
  const isOffline = useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false
  );
  const value = useMemo(() => ({ isOffline }), [isOffline]);
  return <OfflineContext value={value}>{children}</OfflineContext>;
}

export const useOffline = () => use(OfflineContext);

/** Says that there is no connection, at the top of the page. */
export function OfflineNotice() {
  if (!useOffline().isOffline) return null;
  return (
    <Notice icon="offline" look="warning" title="You are offline">
      You see what was saved last. Changes can be saved once you are back online.
    </Notice>
  );
}
