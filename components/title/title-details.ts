import type { TmdbTitleDetail } from "@/lib/services/tmdb.service";
import { minutesText, yearsText } from "@/lib/utils/title-text";

const count = (number: number | undefined, one: string) => number && `${number} ${one}${number === 1 ? "" : "s"}`;
const listText = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** These follow from the years already. */
const EXPECTED = new Set(["Released", "Returning Series"]);

/** What a title is, in one line: "Since 2024, 2 seasons, 16 episodes, drama and mystery". */
export function detailsLine(details: TmdbTitleDetail): string {
  const { mediaType, yearRange, totalSeasons, totalEpisodes, averageRuntimeMinutes, ageRating, genres, status } = details;
  const isSeries = mediaType === "tv";
  const minutes = averageRuntimeMinutes && minutesText(averageRuntimeMinutes);
  const line = [
    yearsText(yearRange),
    isSeries && count(totalSeasons, "season"),
    isSeries && count(totalEpisodes, "episode"),
    isSeries && minutes ? `${minutes} each` : minutes,
    ageRating && `rated ${ageRating}`,
    listText(genres).toLowerCase(),
    status && !EXPECTED.has(status) && status.toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}
