import type { HomeSummary } from "@/lib/services/tracking.service";
import { daysUntil } from "@/lib/utils/dates";

/** An episode that has a date. */
export type Upcoming = HomeSummary["upcoming"][number];

export const episodeInWords = ({ season, episode }: Upcoming) => `Season ${season}, episode ${episode}`;

/** The episodes in the parts of the page. They come in the order of their dates. */
export function byWhen(episodes: Upcoming[]) {
  const within = (from: number, to: number) =>
    episodes.filter(({ airDate }) => {
      const days = daysUntil(airDate);
      return days >= from && days < to;
    });
  return { today: within(-Infinity, 1), thisWeek: within(1, 7), later: within(7, Infinity) };
}
