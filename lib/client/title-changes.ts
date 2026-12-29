/**
 * What a Press Does to a Title
 *
 * Every press sets something to a value and never toggles it, so doing it twice gives
 * the same. That lets a page show it at once and send it again after a reload. The
 * rules are the ones that the server uses. No React, no network.
 */

import type { MediaType, SeasonWatchRange, StatusOverride, TrackedItemDocument } from "@/lib/models/types";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { applyVideos, dropFinishedPlaces, statusOf } from "@/lib/utils/progress";
import { addRangeToIntervals } from "@/lib/utils/ranges";
import type { SeasonSize } from "@/lib/utils/real-episodes";

export interface TitleKey {
  tmdbId: number;
  mediaType: MediaType;
}

export interface TitleInfo {
  title: string;
  posterPath: string | null;
  yearRange: string;
}

export interface SeasonNumbers extends SeasonSize {
  /** Left out when it is 1. In some series the second season goes on with 62. */
  firstEpisode?: number;
}

/** The episodes of a series, for its state and for marking whole seasons. */
export interface SeriesSize {
  totalEpisodes: number;
  seasons: SeasonNumbers[];
}

/** A title in the viewer's lists, as the server sends it. */
export type TrackedTitle = Omit<TrackedItemDocument, "_id" | "userId" | "createdAt" | "updatedAt"> & { _id?: string };

export type TitleChange =
  | { type: "add"; info: TitleInfo; notify: boolean }
  | { type: "remove" }
  | { type: "episodes"; season: number; episodes: number[]; watched: boolean }
  /** `lastEpisode` counts from the start of the season, also when its numbers do not start at 1. */
  | { type: "season"; season: number; lastEpisode: number }
  | { type: "upTo"; season: number; episode: number }
  | { type: "movie"; watched: boolean }
  | { type: "rating"; rating: number | null }
  | { type: "notify"; notify: boolean }
  | { type: "override"; override: StatusOverride };

export const isSameTitle = (a: TitleKey, b: TitleKey) => a.tmdbId === b.tmdbId && a.mediaType === b.mediaType;

function markRange(watched: SeasonWatchRange[], season: number, from: number, to: number): SeasonWatchRange[] {
  // The range functions change the ranges that they are given, so they get a copy
  const saved = (watched.find((s) => s.season === season)?.ranges ?? []).map(([from, to]): [number, number] => [from, to]);
  const marked = { season, ranges: addRangeToIntervals(saved, from, to) };
  return watched.some((s) => s.season === season)
    ? watched.map((s) => (s.season === season ? marked : s))
    : [...watched, marked];
}

/** A series with other watched episodes, and the state and places that follow from them. */
function withWatched(
  title: TrackedTitle,
  watchedEpisodes: SeasonWatchRange[],
  size: SeriesSize | undefined
): TrackedTitle {
  const positions = dropFinishedPlaces(title.positions ?? [], title.watchedEpisodes ?? [], watchedEpisodes);
  const progress = { isMovieWatched: false, watchedEpisodes, positions };
  return {
    ...title,
    watchedEpisodes,
    status: statusOf("tv", progress, size?.totalEpisodes ?? 0, size?.seasons),
    ...(title.positions && { positions }),
  };
}

/** The title after a press. It is null when the title is not in the lists. */
export function applyChange(
  title: TrackedTitle | null,
  key: TitleKey,
  change: TitleChange,
  size?: SeriesSize
): TrackedTitle | null {
  if (change.type === "add") {
    if (title) return title;
    return {
      ...key,
      status: "want_to_watch",
      override: null,
      rating: null,
      notify: change.notify,
      minimalSnapshot: change.info,
      watchedEpisodes: [],
    };
  }
  if (!title || change.type === "remove") return null;

  const watched = title.watchedEpisodes ?? [];
  const firstOf = (season: number) => size?.seasons.find((s) => s.seasonNumber === season)?.firstEpisode ?? 1;
  /** Marks the first episodes of a season, as many as `count`. */
  const markFirst = (all: SeasonWatchRange[], season: number, count: number) =>
    markRange(all, season, firstOf(season), firstOf(season) + count - 1);
  switch (change.type) {
    case "episodes": {
      const videos = change.episodes.map((episode) => ({
        season: change.season,
        episode,
        at: 0,
        watched: change.watched,
      }));
      const progress = { isMovieWatched: false, watchedEpisodes: watched, positions: [] };
      const next = withWatched(title, applyVideos(progress, videos).watchedEpisodes, size);
      // The same as on the server: the first episode turns the notifications on
      const isStarted = next.status === "currently_watching" && title.status === "want_to_watch";
      return { ...next, notify: title.notify || isStarted };
    }
    case "season":
      return withWatched(title, markFirst(watched, change.season, change.lastEpisode), size);
    case "upTo": {
      const before = (size?.seasons ?? []).filter(
        ({ seasonNumber }) => seasonNumber > 0 && seasonNumber < change.season
      );
      const marked = before.reduce((all, s) => markFirst(all, s.seasonNumber, s.episodeCount), watched);
      return withWatched(title, markRange(marked, change.season, firstOf(change.season), change.episode), size);
    }
    case "movie": {
      const positions = change.watched ? [] : (title.positions ?? []);
      const progress = { isMovieWatched: change.watched, watchedEpisodes: [], positions };
      return { ...title, status: statusOf("movie", progress, 0), ...(title.positions && { positions }) };
    }
    case "rating":
      return { ...title, rating: change.rating };
    case "notify":
      return { ...title, notify: change.notify };
    case "override":
      return { ...title, override: change.override };
  }
}

export interface ChangeRequest {
  method: "POST" | "PUT" | "DELETE";
  url: string;
  body?: object;
}

/** The call that saves a press. */
export function requestFor({ tmdbId, mediaType }: TitleKey, change: TitleChange, size?: SeriesSize): ChangeRequest {
  const totalAiredSeriesEpisodes = size?.totalEpisodes ?? 0;
  switch (change.type) {
    case "add":
      return {
        method: "POST",
        url: "/api/tracking",
        body: { tmdbId, mediaType, ...change.info, notify: change.notify },
      };
    case "remove":
      return { method: "DELETE", url: `/api/tracking?tmdbId=${tmdbId}&mediaType=${mediaType}` };
    case "episodes": {
      const episodes = change.episodes.map((episodeNumber) => ({ seasonNumber: change.season, episodeNumber }));
      return { method: "PUT", url: "/api/tracking/episode", body: { tmdbId, episodes, watched: change.watched } };
    }
    case "season":
      return {
        method: "POST",
        url: "/api/tracking/season",
        body: {
          tmdbId,
          seasonNumber: change.season,
          maxAiredEpisode: change.lastEpisode,
          totalAiredSeriesEpisodes,
        },
      };
    case "upTo":
      return {
        method: "POST",
        url: "/api/tracking/all-up-to-here",
        body: {
          tmdbId,
          targetSeason: change.season,
          targetEpisode: change.episode,
          seasonEpisodeCounts: Object.fromEntries(
            (size?.seasons ?? []).map(({ seasonNumber, episodeCount }) => [seasonNumber, episodeCount])
          ),
          totalAiredSeriesEpisodes,
        },
      };
    case "movie":
      return { method: "PUT", url: "/api/tracking/movie", body: { tmdbId, watched: change.watched } };
    case "rating":
      return { method: "POST", url: "/api/tracking/rating", body: { tmdbId, mediaType, rating: change.rating } };
    case "notify":
      return { method: "POST", url: "/api/tracking/notify", body: { tmdbId, mediaType, notify: change.notify } };
    case "override":
      return { method: "POST", url: "/api/tracking/override", body: { tmdbId, mediaType, override: change.override } };
  }
}

/** Whether a press marks this episode as watched. */
function marks(change: TitleChange, { season, episode }: { season: number; episode: number }): boolean {
  switch (change.type) {
    case "episodes":
      return change.watched && change.season === season && change.episodes.includes(episode);
    case "season":
      return change.season === season && episode <= change.lastEpisode;
    case "upTo":
      return season < change.season || (season === change.season && episode <= change.episode);
    default:
      return false;
  }
}

/** Home after a press. What only the server knows comes with its next answer. */
export function applyToHome(home: HomeSummary, { tmdbId, mediaType }: TitleKey, change: TitleChange): HomeSummary {
  const item = home.nowShowing.find((series) => series.tmdbId === tmdbId);
  if (mediaType !== "tv") return home;

  const without = home.nowShowing.filter((series) => series !== item);
  if (change.type === "remove") {
    return { ...home, nowShowing: without, upcoming: home.upcoming.filter((next) => next.tmdbId !== tmdbId) };
  }
  if (!item) return home;
  if (change.type === "override") return change.override ? { ...home, nowShowing: without } : home;

  const episodes = item.episodes.filter((episode) => !marks(change, episode));
  const newlyWatched = item.episodes.length - episodes.length;
  if (newlyWatched === 0) return home;

  const watchedCount = item.watchedCount + newlyWatched;
  if (episodes.length === 0 && item.totalEpisodes !== null && watchedCount >= item.totalEpisodes) {
    const { currently_watching, watched } = home.counts;
    return {
      ...home,
      nowShowing: without,
      counts: { ...home.counts, currently_watching: currently_watching - 1, watched: watched + 1 },
    };
  }
  const moved = { ...item, episodes, watchedCount };
  return { ...home, nowShowing: home.nowShowing.map((series) => (series === item ? moved : series)) };
}

export interface Library {
  items: TrackedTitle[];
  counts?: { wantToWatch: number; currentlyWatching: number; watched: number; total: number };
}

/** The lists with a title as it is now, or without it. A changed title comes first. */
export function applyToLibrary(library: Library, key: TitleKey, title: TrackedTitle | null): Library {
  const others = library.items.filter((item) => !isSameTitle(item, key));
  const items = title ? [title, ...others] : others;
  const count = (status: TrackedTitle["status"]) => items.filter((item) => item.status === status).length;
  return {
    items,
    counts: {
      wantToWatch: count("want_to_watch"),
      currentlyWatching: count("currently_watching"),
      watched: count("watched"),
      total: items.length,
    },
  };
}
