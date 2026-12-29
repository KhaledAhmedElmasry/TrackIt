/**
 * Episodes That Exist
 *
 * An account can hold marks for episodes that a series does not have, because Home once
 * offered episode 13 of a season with 12. They stay saved, and these rules ignore them.
 * No database, no Node.js modules.
 */

import type { SeasonWatchRange } from "../models/types";
import { countEpisodesInRanges, countTotalWatchedStandardEpisodes, isEpisodeInRange } from "./ranges";

export interface SeasonSize {
  seasonNumber: number;
  episodeCount: number;
  /** The numbers of its episodes. Only needed when a mark lies beyond `episodeCount`. */
  episodes?: number[];
}

/**
 * Whether the size of a season is not enough to count its marks: one of them is not real,
 * or the numbers go on from the season before.
 */
export function needsList(watched: SeasonWatchRange[], { seasonNumber, episodeCount }: SeasonSize): boolean {
  const ranges = watched.find(({ season }) => season === seasonNumber)?.ranges ?? [];
  return ranges.some(([, to]) => to > episodeCount);
}

export interface SeriesSize {
  totalEpisodes: number;
  seasons?: SeasonSize[];
}

const sizeOfSeasons = (seasons: SeasonSize[] = []) =>
  seasons.filter(({ seasonNumber }) => seasonNumber > 0).reduce((sum, { episodeCount }) => sum + episodeCount, 0);

/**
 * How many episodes a series has. TMDB's own total can be larger than its seasons together,
 * and a series could then never be finished.
 */
export function countAllEpisodes({ totalEpisodes, seasons }: SeriesSize): number {
  const inSeasons = sizeOfSeasons(seasons);
  return totalEpisodes > 0 && inSeasons > 0 ? Math.min(totalEpisodes, inSeasons) : totalEpisodes || inSeasons;
}

/**
 * How many episodes of the real seasons are watched, without specials.
 *
 * The list of a season decides. Without it only the number of marks counts and never the
 * episode's own number, because in some series the second season goes on with 62.
 */
export function countRealEpisodes(watched: SeasonWatchRange[], seasons: SeasonSize[] | undefined): number {
  if (!seasons?.length) return countTotalWatchedStandardEpisodes(watched);

  return seasons
    .filter(({ seasonNumber }) => seasonNumber > 0)
    .reduce((sum, { seasonNumber, episodeCount, episodes }) => {
      const ranges = watched.find(({ season }) => season === seasonNumber)?.ranges ?? [];
      if (episodes) return sum + episodes.filter((episode) => isEpisodeInRange(ranges, episode)).length;
      return sum + Math.min(episodeCount, countEpisodesInRanges(ranges));
    }, 0);
}
