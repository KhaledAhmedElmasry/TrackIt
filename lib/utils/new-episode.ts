/**
 * Whether the last episode of a series is news for someone who follows it
 *
 * Pure rules for the daily check. No database, no TMDB.
 */

import { LastSeenAiredEpisode, TrackedItemDocument } from "../models/types";
import { isEpisodeInRange } from "./ranges";

/** Without an earlier check to compare with, an episode older than this is no news. */
const RECENT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AiredEpisode {
  seasonNumber: number;
  episodeNumber: number;
  /** Such as 2026-12-29 */
  airDate: string;
}

export interface EpisodeNews {
  /** The viewer gets a notification */
  isNews: boolean;
  /** A finished series goes back under Watching */
  startsAgain: boolean;
}

type FollowedSeries = Pick<
  TrackedItemDocument,
  "status" | "override" | "lastSeenAiredEpisode" | "watchedEpisodes" | "createdAt"
>;

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/**
 * What came since the last check, in words. The viewer hears once of a series, also when
 * several episodes came at once or nobody looked for some days.
 */
export function newsMessage(
  { seasonNumber, episodeNumber, name }: { seasonNumber: number; episodeNumber: number; name?: string },
  seen: LastSeenAiredEpisode | null | undefined
): string {
  const seenSeason = seen?.seasonNumber ?? seen?.season;
  const seenEpisode = seen?.episodeNumber ?? seen?.episode ?? 0;
  const first = !seen ? episodeNumber : seenSeason === seasonNumber ? seenEpisode + 1 : 1;
  return first < episodeNumber
    ? `Season ${seasonNumber}, Episodes ${first} to ${episodeNumber} are now available.`
    : `Season ${seasonNumber}, Episode ${episodeNumber}${name ? ` "${name}"` : ""} is now available.`;
}

/** Whether it is a regular episode after the one that the last check saw, if there was one. */
export function isLaterEpisode(episode: AiredEpisode, seen: LastSeenAiredEpisode | null | undefined): boolean {
  if (episode.seasonNumber === 0) return false;
  if (!seen) return true;
  const season = seen.seasonNumber ?? seen.season ?? 0;
  const number = seen.episodeNumber ?? seen.episode ?? 0;
  return episode.seasonNumber > season || (episode.seasonNumber === season && episode.episodeNumber > number);
}

function isWatched(series: FollowedSeries, episode: AiredEpisode): boolean {
  const ranges = series.watchedEpisodes?.find(({ season }) => season === episode.seasonNumber)?.ranges ?? [];
  return isEpisodeInRange(ranges, episode.episodeNumber);
}

/**
 * `episode` is the last one that aired, and `today` a day such as 2026-12-29.
 *
 * The first check of a series has nothing to compare with. All its episodes would look
 * new then, so only what aired since the series was added counts.
 */
export function checkNewEpisode(series: FollowedSeries, episode: AiredEpisode, today: string): EpisodeNews {
  const seen = series.lastSeenAiredEpisode;
  const isNew = isLaterEpisode(episode, seen) && (Boolean(seen) || episode.airDate >= dayOf(series.createdAt));
  if (!isNew || isWatched(series, episode)) {
    return { isNews: false, startsAgain: false };
  }

  const recently = dayOf(new Date(Date.parse(today) - RECENT_DAYS * DAY_MS));
  return {
    isNews: !series.override && (Boolean(seen) || episode.airDate >= recently),
    startsAgain: series.status === "watched",
  };
}
