"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/marks";
import { useSinglePress } from "@/lib/client/double-press";
import { useKnownSeasons, useSeason } from "@/lib/client/use-titles";
import type { SeasonSize } from "@/lib/utils/real-episodes";
import { shortDate } from "@/lib/utils/dates";
import { SeasonEpisodes } from "./season-episodes";
import { countWatched, firstUnwatched } from "./series-progress";
import { AddButton, RemoveButton } from "./title-actions";
import { TitleHeader, type TitleParts } from "./title-header";
import { TitleSettings } from "./title-settings";

export function SeriesPage({ details, tracked, change }: TitleParts) {
  const once = useSinglePress();
  const seasons = (details.seasonsSummary ?? []).filter(({ seasonNumber }) => seasonNumber > 0);
  const listOf = useKnownSeasons(details.id);
  const watchedIn = (season: SeasonSize) => countWatched(tracked, season, listOf(season.seasonNumber));

  // The list of a season decides. Without it, its size does, which can be more than it lists
  const isUnfinished = (season: SeasonSize) => watchedIn(season) < season.episodeCount;
  const nextSeason = seasons.find((season) => {
    const list = listOf(season.seasonNumber);
    return list ? firstUnwatched(tracked, list) : isUnfinished(season);
  });
  const { data: nextList, isLoading: isNextLoading } = useSeason(details.id, nextSeason?.seasonNumber ?? null);
  const next = firstUnwatched(tracked, nextList);

  // The page opens on the season with the next episode, and stays there when that is watched
  const [chosen, setChosen] = useState<number | null>(null);
  const opened = (nextSeason ?? seasons.find(isUnfinished) ?? seasons[0])?.seasonNumber;
  if (chosen === null && opened !== undefined) setChosen(opened);

  const watched = seasons.reduce((sum, season) => sum + watchedIn(season), 0);
  const all = details.totalEpisodes || seasons.reduce((sum, { episodeCount }) => sum + episodeCount, 0);

  return (
    <div className="flex flex-col gap-8">
      <TitleHeader
        details={details}
        progress={
          tracked && all > 0 && (
            <span className="flex flex-col gap-x-4 gap-y-1.5 md:flex-row md:items-center">
              <span className="block w-full max-w-[420px]">
                <ProgressBar done={watched} all={all} look="thick" />
              </span>
              <span className="shrink-0 text-[15px] text-text/85">
                {watched} of {all} watched
              </span>
            </span>
          )
        }
      >
        {!tracked ? (
          <AddButton details={details} change={change} />
        ) : next ? (
          <Button
            icon="tick"
            onClick={() =>
              once("next", () =>
                change({ type: "episodes", season: next.seasonNumber, episodes: [next.episodeNumber], watched: true })
              )
            }
          >
            Mark S{next.seasonNumber} E{next.episodeNumber} as watched
          </Button>
        ) : (
          !isNextLoading && (
            <p className="font-bold">
              {details.nextEpisodeToAir
                ? `You are up to date. The next episode airs ${shortDate(details.nextEpisodeToAir.airDate)}.`
                : all === 0
                  ? "TMDB has no episodes of this series yet."
                  : watched < all
                    ? "You are up to date."
                    : "You have watched every episode."}
            </p>
          )
        )}
        {tracked && <RemoveButton details={details} change={change} />}
      </TitleHeader>

      {tracked && <TitleSettings tracked={tracked} change={change} />}

      {chosen !== null && (
        <SeasonEpisodes
          details={details}
          tracked={tracked}
          change={change}
          season={chosen}
          onSeason={setChosen}
          nextEpisode={next}
        />
      )}
    </div>
  );
}
