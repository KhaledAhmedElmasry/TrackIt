import type { HomeSummary } from "@/lib/services/tracking.service";
import { shortDate } from "@/lib/utils/dates";

/** A series that is being watched. */
export type Series = HomeSummary["nowShowing"][number];
type Episode = Series["episodes"][number];

export const hrefOf = ({ tmdbId }: { tmdbId: number }) => `/title/tv/${tmdbId}`;

/** "S2 E4", for small places. */
export const shortName = ({ season, episode }: { season: number; episode: number }) => `S${season} E${episode}`;

/** TMDB calls an episode without a name "Episode 4", which is said already. */
const nameOf = ({ name, episode }: Episode) => (name && name !== `Episode ${episode}` ? `: ${name}` : "");

/** The line in the first card. */
export function nextInWords({ episodes: [next], watchedCount }: Series): string {
  if (!next) return `${watchedCount} watched`;
  const place = `eason ${next.season}, episode ${next.episode}`;
  if (next.isAired) return `Next is s${place}${nameOf(next)}`;
  return next.airDate ? `S${place} airs on ${shortDate(next.airDate)}${nameOf(next)}` : `S${place} has no date yet`;
}

/** The line under a title: "S2 E4, 11 of 16 watched". */
export function progressInWords({ episodes: [next], watchedCount, totalEpisodes }: Series): string {
  if (next && !next.isAired) {
    return next.airDate ? `${shortName(next)} airs ${shortDate(next.airDate)}` : `${shortName(next)} has no date yet`;
  }
  const watched = totalEpisodes ? `${watchedCount} of ${totalEpisodes} watched` : `${watchedCount} watched`;
  return next ? `${shortName(next)}, ${watched}` : watched;
}
