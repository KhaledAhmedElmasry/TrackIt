/**
 * What Home Offers to Watch Next in a Series
 *
 * Only episodes that TMDB lists, by their real numbers. Marks for episodes that do not
 * exist are passed over.
 */

import type { TrackedItemDocument } from "../models/types";
import { isEpisodeInRange, countEpisodesInRanges } from "../utils/ranges";
import { needsList } from "../utils/real-episodes";
import type { SeriesInfo } from "./series-info";
import type { TmdbEpisodeSummary, TmdbTitleDetail } from "./tmdb.service";

const AT_MOST = 10;

export interface NextEpisode {
  season: number;
  episode: number;
  name: string | null;
  /** "2027-01-02", or null when nobody knows it yet. */
  airDate: string | null;
  /** The path of its picture in TMDB. */
  stillPath: string | null;
  isAired: boolean;
}

/**
 * The next episodes in order: those after the last watched one, or after a later one that
 * was stopped in the middle. With nothing after it, those that were skipped.
 *
 * Null when it can not be said, because the episodes are not known now.
 */
export async function findNextEpisodes(
  item: TrackedItemDocument,
  details: TmdbTitleDetail,
  info: SeriesInfo
): Promise<NextEpisode[] | null> {
  const seasons = (details.seasonsSummary ?? [])
    .filter(({ seasonNumber, episodeCount }) => seasonNumber > 0 && episodeCount > 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber);
  if (seasons.length === 0) return null;

  const rangesOf = (season: number) => item.watchedEpisodes?.find((s) => s.season === season)?.ranges ?? [];
  const isWatched = ({ seasonNumber, episodeNumber }: TmdbEpisodeSummary) =>
    isEpisodeInRange(rangesOf(seasonNumber), episodeNumber);
  const listOf = async (season: number) => (await info.season(item.tmdbId, season))?.episodes ?? null;

  /** Unwatched episodes from this season on, until there are enough. */
  const collect = async (from: number, isWanted: (episode: TmdbEpisodeSummary) => boolean) => {
    const found: TmdbEpisodeSummary[] = [];
    for (const size of seasons) {
      const { seasonNumber, episodeCount } = size;
      if (seasonNumber < from || found.length >= AT_MOST) continue;
      const isFull = countEpisodesInRanges(rangesOf(seasonNumber)) >= episodeCount;
      if (isFull && !needsList(item.watchedEpisodes ?? [], size)) continue;
      const list = await listOf(seasonNumber);
      if (!list) return found.length > 0 ? found : null;
      found.push(...list.filter((episode) => !isWatched(episode) && isWanted(episode)));
    }
    return found;
  };

  let last = { season: seasons[0].seasonNumber, episode: 0 };
  for (const { seasonNumber } of seasons.toReversed()) {
    if (rangesOf(seasonNumber).length === 0) continue;
    const list = await listOf(seasonNumber);
    if (!list) return null;
    const lastWatched = list.findLast(isWatched);
    if (lastWatched) {
      last = { season: seasonNumber, episode: lastWatched.episodeNumber };
      break;
    }
  }

  const isAfter = (season: number, episode: number, than: { season: number; episode: number }) =>
    season > than.season || (season === than.season && episode > than.episode);
  const started = (item.positions ?? [])
    .filter((place) => isAfter(place.season!, place.episode!, last))
    .sort((a, b) => b.at - a.at)[0];
  // The started one itself is offered, so the search begins just before it
  const start = started ? { season: started.season!, episode: started.episode! - 1 } : last;

  let next = await collect(start.season, (e) => isAfter(e.seasonNumber, e.episodeNumber, start));
  if (next?.length === 0) next = await collect(0, () => true);

  const today = new Date().toISOString().slice(0, 10);
  return (
    next?.slice(0, AT_MOST).map(({ seasonNumber, episodeNumber, name, airDate, stillPath }) => ({
      season: seasonNumber,
      episode: episodeNumber,
      name: name || null,
      airDate: airDate || null,
      stillPath: stillPath || null,
      isAired: Boolean(airDate && airDate <= today),
    })) ?? null
  );
}
