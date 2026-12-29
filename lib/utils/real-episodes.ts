/**
 * Episodes That Exist
 *
 * An account can hold marks for episodes that a series does not have, because Home once
 * offered episode 13 of a season with 12. They stay saved, and these rules ignore them.
 * No database, no Node.js modules.
 */

import type { SeasonWatchRange } from "../models/types";
import { countEpisodesInRanges, countTotalWatchedStandardEpisodes } from "./ranges";

export interface SeasonSize {
  seasonNumber: number;
  episodeCount: number;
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
 * It compares numbers of episodes and never the episode's own number, because in some
 * series the second season goes on with 62 and not with 1.
 */
export function countRealEpisodes(watched: SeasonWatchRange[], seasons: SeasonSize[] | undefined): number {
  if (!seasons?.length) return countTotalWatchedStandardEpisodes(watched);

  return seasons
    .filter(({ seasonNumber }) => seasonNumber > 0)
    .reduce((sum, { seasonNumber, episodeCount }) => {
      const ranges = watched.find(({ season }) => season === seasonNumber)?.ranges ?? [];
      return sum + Math.min(episodeCount, countEpisodesInRanges(ranges));
    }, 0);
}
