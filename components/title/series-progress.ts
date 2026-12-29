import type { TrackedTitle } from "@/lib/client/title-changes";
import type { TmdbEpisodeSummary, TmdbSeasonDetail } from "@/lib/services/tmdb.service";
import { countEpisodesInRanges, isEpisodeInRange } from "@/lib/utils/ranges";
import type { SeasonSize } from "@/lib/utils/real-episodes";

const rangesOf = (tracked: TrackedTitle | null, season: number) =>
  tracked?.watchedEpisodes?.find((entry) => entry.season === season)?.ranges ?? [];

export const isWatched = (tracked: TrackedTitle | null, { seasonNumber, episodeNumber }: TmdbEpisodeSummary) =>
  isEpisodeInRange(rangesOf(tracked, seasonNumber), episodeNumber);

/**
 * How many episodes of a season are watched. An account can hold marks for episodes that
 * do not exist, so the season's own list decides, or its size until the list is there.
 */
export function countWatched(
  tracked: TrackedTitle | null,
  { seasonNumber, episodeCount }: SeasonSize,
  list: TmdbSeasonDetail | null
): number {
  if (list) return list.episodes.filter((episode) => isWatched(tracked, episode)).length;
  return Math.min(episodeCount, countEpisodesInRanges(rangesOf(tracked, seasonNumber)));
}

/** The first episode of a season that can be watched and is not. */
export const firstUnwatched = (tracked: TrackedTitle | null, list: TmdbSeasonDetail | null) =>
  list?.episodes.find((episode) => episode.isAired && !isWatched(tracked, episode));
