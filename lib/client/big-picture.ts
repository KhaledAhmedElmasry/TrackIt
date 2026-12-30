import { useLayoutEffect, useSyncExternalStore } from "react";

/** The picture behind the page that is open. The page says which one, and the frame draws it. */
let picture: string | null = null;
const listeners = new Set<() => void>();

function show(path: string | null) {
  picture = path;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** For the page: a backdrop of TMDB lies behind it for as long as it is open. */
export function useBigPicture(path: string | null | undefined): void {
  useLayoutEffect(() => {
    show(path ?? null);
    return () => show(null);
  }, [path]);
}

/** For the frame. */
export const useShownPicture = () =>
  useSyncExternalStore(
    subscribe,
    () => picture,
    () => null
  );
