/**
 * Pure Rules for What Was Watched and Where the Viewer Stopped
 *
 * Shared by the site's own buttons, the import and the sync with Forgaya, so a
 * title always gets the same state. No database, no Node.js modules.
 */

import { MediaType, SeasonWatchRange, WatchPosition, WatchStatus } from "../models/types";
import {
  addEpisodeToRanges,
  countTotalWatchedStandardEpisodes,
  deriveWatchStatus,
  isEpisodeInRange,
  removeEpisodeFromRanges,
} from "./ranges";
import { countAllEpisodes, countRealEpisodes, type SeasonSize, type SeriesSize } from "./real-episodes";

/** One video of a title. A movie has neither a season nor an episode. */
export interface VideoKey {
  season?: number;
  episode?: number;
}

export interface Progress {
  isMovieWatched: boolean;
  watchedEpisodes: SeasonWatchRange[];
  positions: WatchPosition[];
}

/** What is new about one video. Whatever is left out stays as it is. */
export interface VideoChange extends VideoKey {
  /** When it happened, in seconds since 1970 */
  at: number;
  watched?: boolean;
  position?: { seconds: number; length: number } | null;
}

const isSameVideo = (a: VideoKey, b: VideoKey) => a.season === b.season && a.episode === b.episode;

function isEpisodeWatched(seasons: SeasonWatchRange[], { season, episode }: VideoKey): boolean {
  const ranges = seasons.find((s) => s.season === season)?.ranges ?? [];
  return episode !== undefined && isEpisodeInRange(ranges, episode);
}

export function isVideoWatched(progress: Progress, video: VideoKey): boolean {
  return video.season === undefined ? progress.isMovieWatched : isEpisodeWatched(progress.watchedEpisodes, video);
}

function markVideo(progress: Progress, video: VideoKey, watched: boolean): Progress {
  const { season, episode } = video;
  if (season === undefined || episode === undefined) {
    return { ...progress, isMovieWatched: watched };
  }

  // The range functions change the ranges that they are given, so they get a copy
  const current = progress.watchedEpisodes.find((s) => s.season === season);
  const ranges = (current?.ranges ?? []).map(([from, to]): [number, number] => [from, to]);
  const marked = {
    season,
    ranges: watched ? addEpisodeToRanges(ranges, episode) : removeEpisodeFromRanges(ranges, episode),
  };

  const seasons = current
    ? progress.watchedEpisodes.map((s) => (s === current ? marked : s))
    : [...progress.watchedEpisodes, marked];
  return { ...progress, watchedEpisodes: seasons.filter((s) => s.ranges.length > 0) };
}

const isSamePlace = (a: WatchPosition, b: WatchPosition) =>
  a.at === b.at && a.seconds === b.seconds && a.length === b.length;

/** Replaces the place of the same video, unless the saved one is newer. */
function savePlace(positions: WatchPosition[], place: WatchPosition): WatchPosition[] {
  const saved = positions.find((p) => isSameVideo(p, place));
  if (!saved) return [...positions, place];
  if (saved.at > place.at || isSamePlace(saved, place)) return positions;
  return positions.map((p) => (p === saved ? place : p));
}

function applyVideo(progress: Progress, { at, watched, position, ...video }: VideoChange): Progress {
  let next = progress;
  if (watched !== undefined && watched !== isVideoWatched(progress, video)) {
    next = markVideo(progress, video, watched);
  }

  if (position) {
    return { ...next, positions: savePlace(next.positions, { ...video, ...position, at }) };
  }

  const isFinishedNow = position === undefined && watched === true && next !== progress;
  const isRemoved = (p: WatchPosition) => isSameVideo(p, video) && (isFinishedNow || (position === null && p.at <= at));
  return { ...next, positions: next.positions.filter((p) => !isRemoved(p)) };
}

export function applyVideos(progress: Progress, videos: VideoChange[]): Progress {
  return videos.reduce(applyVideo, progress);
}

/** Drops the places of episodes that became watched. One that is watched again keeps its place. */
export function dropFinishedPlaces(
  positions: WatchPosition[],
  before: SeasonWatchRange[],
  after: SeasonWatchRange[]
): WatchPosition[] {
  return positions.filter((p) => isEpisodeWatched(before, p) || !isEpisodeWatched(after, p));
}

/** Puts two lists of places together. The newest place of each video wins. */
export function mergePlaces(saved: WatchPosition[], incoming: WatchPosition[]): WatchPosition[] {
  return incoming.reduce(savePlace, saved);
}

/**
 * The list that a title belongs to.
 *
 * It follows the watched marks. A title that is not finished is also "currently
 * watching" while a video of it was stopped in the middle. A special never brings
 * back a finished series, because specials do not count toward its episodes. With the
 * seasons of the series, marks for episodes that do not exist do not count either.
 */
export function statusOf(
  mediaType: MediaType,
  progress: Progress,
  totalEpisodes: number,
  seasons?: SeasonSize[]
): WatchStatus {
  const marked = deriveWatchStatus({
    mediaType,
    watchedCount: countRealEpisodes(progress.watchedEpisodes, seasons),
    totalAiredCount: countAllEpisodes({ totalEpisodes, seasons }),
    isMovieWatched: progress.isMovieWatched,
  });
  const started = progress.positions.filter((p) => !isVideoWatched(progress, p));

  if (marked === "want_to_watch" && started.length > 0) return "currently_watching";
  if (marked === "watched" && started.some((p) => p.season)) return "currently_watching";
  return marked;
}

/** Whether a mark of a regular episode was taken away. */
export function isAnyUnmarked(before: SeasonWatchRange[], after: SeasonWatchRange[]): boolean {
  return before.some(({ season, ranges }) => {
    const left = after.find((s) => s.season === season)?.ranges ?? [];
    return season > 0 && ranges.some(([from, to]) => !left.some((range) => range[0] <= from && range[1] >= to));
  });
}

/**
 * The list of a series when its number of episodes may not be known. What was finished
 * stays so then, while no mark was taken away.
 */
export function statusOfSeries(progress: Progress, size: SeriesSize | null, staysFinished: boolean): WatchStatus {
  if (size) return statusOf("tv", progress, size.totalEpisodes, size.seasons);
  return statusOf("tv", progress, staysFinished ? countTotalWatchedStandardEpisodes(progress.watchedEpisodes) : 0);
}
