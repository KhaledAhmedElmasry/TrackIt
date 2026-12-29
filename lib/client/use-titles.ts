"use client";

/**
 * The Viewer's Titles, for the Pages
 *
 * What the server said last, with every press on top that is still on its way.
 */

import { useCallback, useMemo } from "react";
import { useAuth } from "@/components/auth/auth-context";
import type { HomeSummary } from "@/lib/services/tracking.service";
import type { TmdbSeasonDetail, TmdbTitleDetail } from "@/lib/services/tmdb.service";
import { needsList } from "@/lib/utils/real-episodes";
import { cacheKey, getCached, useCachedFetch } from "./cache";
import { HOME_URL, LIBRARY_URL, press, titleUrl, useWaiting } from "./outbox";
import {
  applyChange,
  applyToHome,
  applyToLibrary,
  isSameTitle,
  type Library,
  type TitleChange,
  type TitleInfo,
  type TitleKey,
  type TrackedTitle,
} from "./title-changes";

export const seasonUrl = (tmdbId: number, season: number) => `/api/tmdb/season?tvId=${tmdbId}&season=${season}`;
/** Episode lists are the same for everyone, so one copy serves every account. */
export const seasonKey = (tmdbId: number, season: number) => cacheKey("tmdb", seasonUrl(tmdbId, season));

interface TitlePage {
  details: TmdbTitleDetail;
  tracked: TrackedTitle | null;
}

/** One title: what it is, how far the viewer is, and `change` for every button on its page. */
export function useTitle(tmdbId: number, mediaType: TitleKey["mediaType"]) {
  const { user } = useAuth();
  const userId = user?.id;
  const { data, isLoading, problem, refresh } = useCachedFetch<TitlePage>(titleUrl({ tmdbId, mediaType }), userId);
  const waiting = useWaiting(userId);

  const tracked = useMemo(() => {
    const key = { tmdbId, mediaType };
    return waiting
      .filter((entry) => isSameTitle(entry, key))
      .reduce((title, { change, size }) => applyChange(title, key, change, size), data?.tracked ?? null);
  }, [data, waiting, tmdbId, mediaType]);

  const details = data?.details ?? null;
  const change = useCallback(
    (wanted: TitleChange) => {
      if (!userId || !details) return;
      const { title, posterPath, yearRange, totalEpisodes = 0, seasonsSummary = [] } = details;
      const watched = tracked?.watchedEpisodes ?? [];
      const seasons = seasonsSummary.map(({ seasonNumber, episodeCount }) => {
        const season = { seasonNumber, episodeCount };
        const list = needsList(watched, season) && getCached<TmdbSeasonDetail>(seasonKey(tmdbId, seasonNumber));
        return list ? { ...season, episodes: list.episodes.map((e) => e.episodeNumber) } : season;
      });
      const size = mediaType === "tv" ? { totalEpisodes, seasons } : undefined;
      const add: TitleChange = { type: "add", info: { title, posterPath, yearRange }, notify: mediaType === "tv" };
      // A mark needs the title in the lists first
      const isAddedFirst = !tracked && wanted.type !== "add" && wanted.type !== "remove";
      press(userId, { tmdbId, mediaType, name: title, size }, ...(isAddedFirst ? [add, wanted] : [wanted]));
    },
    [userId, details, tracked, tmdbId, mediaType]
  );

  return { details, tracked, isLoading, problem, change, refresh };
}

type NowShowing = HomeSummary["nowShowing"][number];

export function useHome() {
  const { user } = useAuth();
  const userId = user?.id;
  const { data, problem, refresh } = useCachedFetch<HomeSummary>(userId ? HOME_URL : null, userId);
  const waiting = useWaiting(userId);

  const home = useMemo(
    () => data && waiting.reduce((summary, entry) => applyToHome(summary, entry, entry.change), data),
    [data, waiting]
  );

  /** Marks the next episode of a series, and shows the one after it. */
  const markNext = useCallback(
    ({ tmdbId, title, episodes: [next] }: NowShowing) => {
      if (!userId || !next) return;
      const change: TitleChange = { type: "episodes", season: next.season, episodes: [next.episode], watched: true };
      press(userId, { tmdbId, mediaType: "tv", name: title }, change);
    },
    [userId]
  );

  return { home, problem, markNext, refresh };
}

export function useLibrary() {
  const { user } = useAuth();
  const userId = user?.id;
  const { data, isLoading, problem, refresh } = useCachedFetch<Library>(userId ? LIBRARY_URL : null, userId);
  const waiting = useWaiting(userId);

  const library = useMemo(
    () =>
      data &&
      waiting.reduce((lists, entry) => {
        const saved = lists.items.find((item) => isSameTitle(item, entry)) ?? null;
        const { tmdbId, mediaType, change, size } = entry;
        return applyToLibrary(lists, entry, applyChange(saved, { tmdbId, mediaType }, change, size));
      }, data),
    [data, waiting]
  );

  const add = useCallback(
    (title: TitleKey, info: TitleInfo) => {
      if (!userId) return;
      press(userId, { ...title, name: info.title }, { type: "add", info, notify: title.mediaType === "tv" });
    },
    [userId]
  );

  return { library, isLoading, problem, add, refresh };
}
