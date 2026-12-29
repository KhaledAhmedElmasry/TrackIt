import type { MediaType, WatchStatus } from "../models/types";

export const LIST_NAMES: Record<WatchStatus, string> = {
  want_to_watch: "Want to watch",
  currently_watching: "Watching",
  watched: "Watched",
};

const KIND_NAMES: Record<MediaType, string> = { movie: "Movie", tv: "Series" };

/** "2015 - 2019" as "2015 to 2019", and a series that goes on as "since 2015". */
export function yearsText(yearRange: string | undefined): string {
  const [from, to] = (yearRange ?? "").split("-").map((part) => part.trim());
  if (!/^\d{4}$/.test(from)) return "";
  if (to === undefined || to === from) return from;
  return to ? `${from} to ${to}` : `since ${from}`;
}

/** "Jan 2", with the year when it is another one. */
export function dayText(isoDay: string): string {
  const day = new Date(`${isoDay}T00:00:00`);
  const year = day.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return day.toLocaleDateString("en-US", { month: "short", day: "numeric", year });
}

/** "45 min", and longer ones as "1 h 52 min". */
export function minutesText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}

/** What a title is, in a few words: "Series, 2015 to 2019". */
export function describeTitle(mediaType: MediaType, yearRange: string | undefined): string {
  return [KIND_NAMES[mediaType], yearsText(yearRange)].filter(Boolean).join(", ");
}
