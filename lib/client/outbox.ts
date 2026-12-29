"use client";

/**
 * Presses That Are on Their Way
 *
 * A press is shown at once and waits here until the server has saved it. It is also
 * kept in the browser's storage, so a reload in the middle does not lose it. The
 * presses of one title are sent in order, one request at a time, also with two tabs
 * open. One that can not be saved goes back, with a message.
 *
 * Sending belongs to this module and not to a page, because Next.js stops the effects
 * of a page that it hides.
 */

import { useEffect, useSyncExternalStore } from "react";
import { apiErrorMessage } from "./api-error";
import {
  STORAGE_PREFIX,
  cacheKey,
  getCached,
  loadCached,
  markChanged,
  notifyCache,
  onCacheCleared,
  rereadCache,
  setCached,
  subscribeToCache,
} from "./cache";
import {
  applyChange,
  applyToHome,
  applyToLibrary,
  isSameTitle,
  requestFor,
  type Library,
  type SeriesSize,
  type TitleChange,
  type TitleKey,
  type TrackedTitle,
} from "./title-changes";
import type { HomeSummary } from "@/lib/services/tracking.service";

/** The number changes with the shape of the answer, so a copy from before is never shown. */
export const HOME_URL = "/api/tracking/home?v=2";
export const LIBRARY_URL = "/api/tracking";
export const titleUrl = ({ tmdbId, mediaType }: TitleKey) => `/api/tmdb/title?id=${tmdbId}&type=${mediaType}`;

export interface PressedTitle extends TitleKey {
  /** For the message when it can not be saved. */
  name: string;
  size?: SeriesSize;
}

export interface WaitingChange extends PressedTitle {
  id: string;
  change: TitleChange;
}

const RETRY_AFTER_MS = [1000, 3000];
const PATIENCE_MS = 20_000;
const NONE: readonly WaitingChange[] = [];

const waiting = new Map<string, readonly WaitingChange[]>();
/** Presses that could not be written to the storage, so only this tab knows them. */
const onlyHere = new Set<string>();
const sending = new Set<string>();
let pressCount = 0;
let currentUser: string | null = null;
let problem: string | null = null;

// --- The list and its copy in the storage ---

const storagePrefix = (userId: string) => `${STORAGE_PREFIX}${cacheKey(userId, "waiting")}|`;

function readStorage(userId: string): WaitingChange[] {
  const prefix = storagePrefix(userId);
  const found: WaitingChange[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const raw = key?.startsWith(prefix) ? localStorage.getItem(key) : null;
      if (raw) found.push(JSON.parse(raw) as WaitingChange);
    }
  } catch {
    // Storage unavailable: this tab only has what it knows itself
  }
  return found.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Whether another tab has saved this press, or gave up on it. */
function isGone(userId: string, { id }: WaitingChange): boolean {
  if (onlyHere.has(id)) return false;
  try {
    return localStorage.getItem(storagePrefix(userId) + id) === null;
  } catch {
    return false;
  }
}

/** What is not saved yet, the oldest first. The list is a new one only after a change. */
export function getWaiting(userId: string): readonly WaitingChange[] {
  let list = waiting.get(userId);
  if (!list) {
    list = readStorage(userId);
    waiting.set(userId, list);
  }
  return list;
}

function add(userId: string, changes: WaitingChange[]) {
  waiting.set(userId, [...getWaiting(userId), ...changes]);
  for (const change of changes) {
    try {
      localStorage.setItem(storagePrefix(userId) + change.id, JSON.stringify(change));
    } catch {
      onlyHere.add(change.id);
    }
  }
}

function drop(userId: string, changes: readonly WaitingChange[]) {
  const ids = new Set(changes.map(({ id }) => id));
  waiting.set(
    userId,
    getWaiting(userId).filter(({ id }) => !ids.has(id))
  );
  for (const id of ids) {
    onlyHere.delete(id);
    try {
      localStorage.removeItem(storagePrefix(userId) + id);
    } catch {
      // Then it was never stored
    }
  }
}

// Signing out. What waits belongs to that account, and must never reach the next one.
onCacheCleared(() => {
  waiting.clear();
  onlyHere.clear();
  problem = null;
});

if (typeof window !== "undefined") {
  // Another tab pressed something, or saved it
  window.addEventListener("storage", ({ key }) => {
    if (!currentUser || !key?.startsWith(storagePrefix(currentUser))) return;
    const mine = getWaiting(currentUser).filter(({ id }) => onlyHere.has(id));
    waiting.set(currentUser, [...readStorage(currentUser), ...mine]);
    notifyCache();
    sendWaiting(currentUser);
  });
}

// --- Pressing and sending ---

const newId = () =>
  [String(Date.now()).padStart(14, "0"), String(++pressCount).padStart(6, "0"), Math.random().toString(36).slice(2)].join("-");

/** Shows the changes at once and saves them, in this order. */
export function press(userId: string, title: PressedTitle, ...changes: TitleChange[]) {
  const { tmdbId, mediaType, name, size } = title;
  problem = null;
  add(
    userId,
    changes.map((change) => ({ id: newId(), tmdbId, mediaType, name, ...(size && { size }), change }))
  );
  notifyCache();
  void sendTitle(userId, title);
}

/** Sends whatever still waits, such as after a reload. */
export function sendWaiting(userId: string) {
  currentUser = userId;
  for (const change of getWaiting(userId)) void sendTitle(userId, change);
}

/** Waits until everything is saved, or for `atMostMs`. */
export function finishWaiting(userId: string, atMostMs: number): Promise<void> {
  return new Promise((resolve) => {
    const end = () => {
      clearTimeout(timer);
      stop();
      resolve();
    };
    const timer = setTimeout(end, atMostMs);
    const stop = subscribeToCache(() => {
      if (getWaiting(userId).length === 0) end();
    });
    if (getWaiting(userId).length === 0) end();
  });
}

/** Only one tab at a time may send the changes of a title. */
async function takeTurn(name: string, work: () => Promise<void>) {
  if (!navigator.locks) return work();
  let isMyTurn = false;
  try {
    await navigator.locks.request(name, () => {
      isMyTurn = true;
      return work();
    });
  } catch (error) {
    // Some browsers have locks but refuse them, such as in private mode
    if (isMyTurn) throw error;
    await work();
  }
}

async function sendTitle(userId: string, title: TitleKey) {
  const name = `trackit:${userId}:${title.mediaType}:${title.tmdbId}`;
  if (sending.has(name)) return;
  sending.add(name);
  try {
    while (waitingFor(userId, title).length > 0) {
      await takeTurn(name, () => sendNext(userId, title));
    }
  } finally {
    sending.delete(name);
  }

  if (getWaiting(userId).length === 0) reload(userId, HOME_URL);
}

const waitingFor = (userId: string, title: TitleKey) =>
  getWaiting(userId).filter((change) => isSameTitle(change, title));

/** Asks again for what a page showed before. Pages that were not open yet ask by themselves. */
function reload(userId: string, url: string) {
  if (getCached(cacheKey(userId, url)) !== null) void loadCached(userId, url);
}

/** Changes that need the ones before them to be saved first. */
const NEEDS_ORDER = new Set<TitleChange["type"]>(["add", "remove", "season", "upTo"]);

/**
 * What is left of a change when the later ones are known: nothing when they set the
 * same thing again.
 */
function stillWanted(change: TitleChange, later: TitleChange[]): TitleChange | null {
  if (NEEDS_ORDER.has(change.type)) return change;

  const end = later.findIndex(({ type }) => NEEDS_ORDER.has(type));
  const same = (end < 0 ? later : later.slice(0, end)).filter(({ type }) => type === change.type);
  if (change.type !== "episodes") return same.length > 0 ? null : change;

  const isSetAgain = (episode: number) =>
    same.some((next) => next.type === "episodes" && next.season === change.season && next.episodes.includes(episode));
  const episodes = change.episodes.filter((episode) => !isSetAgain(episode));
  return episodes.length > 0 ? { ...change, episodes } : null;
}

async function sendNext(userId: string, title: TitleKey) {
  const list = waitingFor(userId, title);
  // Another tab saved everything while this one waited for its turn
  if (list.length === 0) return;
  const gone = list.filter((entry) => isGone(userId, entry));
  if (gone.length > 0) {
    drop(userId, gone);
    rereadCache();
    return;
  }

  const changes = list.map(({ change }) => change);
  const wanted = stillWanted(changes[0], changes.slice(1));
  if (!wanted) {
    drop(userId, [list[0]]);
    return;
  }

  // Episodes that were pressed one after the other go together
  const group = [list[0]];
  let change = wanted;
  if (change.type === "episodes") {
    for (let i = 1; i < list.length; i++) {
      const next = changes[i];
      if (next.type !== "episodes" || next.season !== change.season || next.watched !== change.watched) break;
      const more = stillWanted(next, changes.slice(i + 1));
      if (more?.type === "episodes") change = { ...change, episodes: [...change.episodes, ...more.episodes] };
      group.push(list[i]);
    }
  }

  const isWaiting = () => getWaiting(userId).some(({ id }) => id === list[0].id);
  const result = await send(title, change, list[0].size, isWaiting);
  // Signing out in the meantime ended it
  if (!isWaiting()) return;

  if (result.isSaved) {
    saveToPages(userId, { ...list[0], change }, result.item);
    drop(userId, group);
  } else {
    // Nothing can be saved for a title that could not be added
    drop(userId, change.type === "add" ? waitingFor(userId, title) : group);
    problem = `“${list[0].name}” could not be saved, so your change went back. ${result.reason}`;
    reload(userId, titleUrl(title));
  }
  notifyCache();
}

type Result = { isSaved: true; item?: TrackedTitle | null } | { isSaved: false; reason: string };

async function send(
  title: TitleKey,
  change: TitleChange,
  size: SeriesSize | undefined,
  isWaiting: () => boolean
): Promise<Result> {
  const { method, url, body } = requestFor(title, change, size);
  let reason = "";
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        method,
        // The browser finishes it also when the page is closed or reloaded
        keepalive: true,
        signal: AbortSignal.timeout?.(PATIENCE_MS),
        ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      const json = await response.json().catch(() => null);
      if (response.ok) return { isSaved: true, item: json?.data?.item ?? json?.data?.tracked };

      if (response.status === 401) return { isSaved: false, reason: "Please sign in again." };
      if (response.status < 500 && response.status !== 429) {
        return { isSaved: false, reason: apiErrorMessage(json, "Please try again.") };
      }
      reason = "Please try again in a moment.";
    } catch {
      reason = "Check your connection and try again.";
    }

    if (attempt === RETRY_AFTER_MS.length) return { isSaved: false, reason };
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS[attempt]));
    if (!isWaiting()) return { isSaved: false, reason };
  }
}

/** Writes a saved change into what the pages show, so it stays when it stops waiting. */
function saveToPages(userId: string, { change, size, ...title }: WaitingChange, item?: TrackedTitle | null) {
  const update = <T,>(url: string, updater: (saved: T) => T) => {
    const key = cacheKey(userId, url);
    const saved = getCached<T>(key);
    if (saved === null) markChanged(key);
    else setCached(key, updater(saved));
  };
  const after = (tracked: TrackedTitle | null) => item ?? applyChange(tracked, title, change, size);

  update<{ tracked: TrackedTitle | null }>(titleUrl(title), (page) => ({ ...page, tracked: after(page.tracked) }));
  update<HomeSummary>(HOME_URL, (home) => applyToHome(home, title, change));
  update<Library>(LIBRARY_URL, (library) =>
    applyToLibrary(library, title, after(library.items.find((saved) => isSameTitle(saved, title)) ?? null))
  );
}

// --- For the pages ---

export const getSaveProblem = () => problem;

export function dismissSaveProblem() {
  problem = null;
  notifyCache();
}

export const useSaveProblem = () => useSyncExternalStore(subscribeToCache, getSaveProblem, () => null);

export const useWaiting = (userId: string | undefined) =>
  useSyncExternalStore(
    subscribeToCache,
    () => (userId ? getWaiting(userId) : NONE),
    () => NONE
  );

/** Belongs in the frame around all pages: sends what still waits from before a reload. */
export function useSendWaiting(userId: string | undefined) {
  useEffect(() => {
    if (userId) sendWaiting(userId);
  }, [userId]);
}
