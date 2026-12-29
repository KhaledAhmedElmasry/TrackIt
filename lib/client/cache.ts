"use client";

/**
 * Client-side stale-while-revalidate cache for API reads.
 *
 * Pages render the last known response instantly from memory/localStorage, then
 * refresh it from the network in the background. Entries are scoped by user id so
 * switching accounts never shows another account's data, and everything is wiped
 * on logout (see clearCache).
 */

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { apiErrorMessage } from "./api-error";

/** Whatever is stored under it is wiped on logout. */
export const STORAGE_PREFIX = "trackit:cache:";
const MISS = Symbol("miss");

const memory = new Map<string, unknown>();
// What to say about keys whose last network refresh failed while nothing was cached
const failures = new Map<string, string>();
const listeners = new Set<() => void>();
const FAILED = "Could not reach the server. Check your connection and try again.";

/*
 * Answers do not always come in the order they were asked for, and one that was asked
 * for before a change must not undo it. So everything gets a number in order.
 */
const MAX_TRIES = 3;
let clock = 0;
let clearedAt = 0;
const changedAt = new Map<string, number>();
const answeredAt = new Map<string, number>();

/** Goes up with everything that is saved here. */
let version = 0;

/** Tells everyone who reads the cache to look again. */
export function notifyCache() {
  version += 1;
  for (const listener of listeners) listener();
}

export function subscribeToCache(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const clearListeners = new Set<() => void>();

/** Runs when everything is wiped, before anyone looks again. */
export function onCacheCleared(listener: () => void) {
  clearListeners.add(listener);
}

/** Another tab changed something: forget the copy in memory and read it again. */
export function rereadCache() {
  memory.clear();
  notifyCache();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", ({ key }) => {
    if (!key?.startsWith(STORAGE_PREFIX)) return;
    const changed = key.slice(STORAGE_PREFIX.length);
    memory.delete(changed);
    markChanged(changed);
    notifyCache();
  });
}

export function getCached<T>(key: string): T | null {
  if (!memory.has(key)) {
    let value: unknown = MISS;
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key);
      if (raw !== null) value = JSON.parse(raw);
    } catch {
      // Storage unavailable (private mode) or corrupt entry: treat as a miss
    }
    memory.set(key, value);
  }
  const value = memory.get(key);
  return value === MISS ? null : (value as T);
}

/**
 * For reading several entries with `getCached` while drawing. Without it React does not
 * know that they changed.
 */
export function useCacheReader(): typeof getCached {
  useSyncExternalStore(
    subscribeToCache,
    () => version,
    () => 0
  );
  return getCached;
}

/** Answers that were asked for before now are out of date for this key. */
export function markChanged(key: string) {
  changedAt.set(key, ++clock);
}

/** Saves a value that was changed here. */
export function setCached<T>(key: string, value: T) {
  markChanged(key);
  store(key, value);
}

function store(key: string, value: unknown) {
  memory.set(key, value);
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage blocked: the in-memory copy still works
  }
  notifyCache();
}

/** Drops every cached response (call on logout). */
export function clearCache() {
  clearedAt = ++clock;
  memory.clear();
  failures.clear();
  for (const listener of clearListeners) listener();
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX)) localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
  notifyCache();
}

/** Cache key for a URL, scoped to a user (or "anon"). */
export function cacheKey(scope: string, url: string) {
  return `${scope}|${url}`;
}

/**
 * Asks the server and saves its answer. An answer that is out of date by the time it
 * comes is not saved: a newer one is there already, or it is asked for again.
 */
export async function loadCached<T>(scope: string, url: string, triesLeft = MAX_TRIES): Promise<T | null> {
  const key = cacheKey(scope, url);
  const asked = ++clock;
  let problem = FAILED;
  try {
    const res = await fetch(url, { cache: "no-store" });
    const json = await res.json();
    if (clearedAt > asked) return null;
    if ((answeredAt.get(key) ?? 0) > asked) return getCached<T>(key);
    // Without a network the service worker gives what it kept, which can be from before a press
    if (res.headers.get("X-Offline-Copy") && getCached(key) !== null) return getCached<T>(key);
    if (json?.success) {
      if ((changedAt.get(key) ?? 0) > asked && triesLeft > 1) return loadCached(scope, url, triesLeft - 1);
      answeredAt.set(key, asked);
      failures.delete(key);
      store(key, json.data);
      return json.data as T;
    }
    problem = apiErrorMessage(json, FAILED);
  } catch {
    // Offline or server error: keep showing the cached copy
  }
  if (clearedAt < asked && getCached(key) === null && failures.get(key) !== problem) {
    failures.set(key, problem);
    notifyCache();
  }
  return null;
}

/**
 * Reads `data` from a `{ success, data }` API response, showing the cached copy first.
 * Pass `url = null` to skip (e.g. while signed out).
 */
export function useCachedFetch<T>(url: string | null, scope: string | undefined) {
  const key = url && scope ? cacheKey(scope, url) : null;

  const data = useSyncExternalStore(
    subscribeToCache,
    () => (key ? getCached<T>(key) : null),
    () => null
  );
  const problem = useSyncExternalStore(
    subscribeToCache,
    () => (key ? (failures.get(key) ?? null) : null),
    () => null
  );

  const refresh = useCallback(
    async (): Promise<T | null> => (url && scope ? loadCached<T>(scope, url) : null),
    [url, scope]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Optimistically replace the cached value (e.g. after a mutation). */
  const mutate = useCallback(
    (updater: (prev: T | null) => T) => {
      if (key) setCached(key, updater(getCached<T>(key)));
    },
    [key]
  );

  return {
    data,
    isLoading: key !== null && data === null && problem === null,
    /** Why there is nothing to show. It is null while there is a copy. */
    problem: data === null ? problem : null,
    refresh,
    mutate,
  };
}
