"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropDown } from "@/components/ui/drop-down";
import { Notice } from "@/components/ui/notice";
import { PageLoading } from "@/components/ui/page";
import { useSeason } from "@/lib/client/use-titles";
import type { TmdbEpisodeSummary } from "@/lib/services/tmdb.service";
import { EpisodeRow } from "./episode-row";
import { firstUnwatched, isWatched } from "./series-progress";
import type { TitleParts } from "./title-header";

interface SeasonEpisodesProps extends TitleParts {
  season: number;
  onSeason: (season: number) => void;
  /** The next one to watch in the whole series. */
  nextEpisode: TmdbEpisodeSummary | undefined;
}

/** One season at a time, with every episode of it. */
export function SeasonEpisodes({ details, tracked, change, season, onSeason, nextEpisode }: SeasonEpisodesProps) {
  const { data: list, problem, refresh } = useSeason(details.id, season);
  /** The episode that was marked last. The ones before it are offered in its row. */
  const [justMarked, setJustMarked] = useState<number | null>(null);
  // The specials come last
  const seasons = [...(details.seasonsSummary ?? [])].sort((a, b) => Number(a.seasonNumber === 0) - Number(b.seasonNumber === 0));
  const isSpecials = season === 0;

  const aired = list?.episodes.filter(({ isAired }) => isAired) ?? [];
  const watched = aired.filter((episode) => isWatched(tracked, episode)).length;
  const toCome = (list?.episodes.length ?? 0) - aired.length;
  const first = firstUnwatched(tracked, list);

  return (
    <section aria-label="Episodes" className="flex flex-wrap items-center gap-x-5 gap-y-4">
      <DropDown
        label="Season"
        options={seasons.map(({ seasonNumber }) => ({
          value: seasonNumber,
          label: seasonNumber === 0 ? "Specials" : `Season ${seasonNumber}`,
        }))}
        value={season}
        onChange={(next) => {
          setJustMarked(null);
          onSeason(next);
        }}
      />
      {list && list.episodes.length > 0 && (
        <span className="min-w-0 quiet text-sm max-md:flex-1 max-md:text-right">
          {isSpecials
            ? "Specials do not count toward the series."
            : toCome > 0
              ? `${watched} of ${aired.length} aired watched, ${toCome} still to come`
              : `${watched} of ${aired.length} watched`}
        </span>
      )}
      {!isSpecials && watched < aired.length && (
        // Under the episodes on a phone, where it does not come between
        <span className="max-md:order-1 max-md:w-full md:ml-auto">
          <Button look="second" isWide onClick={() => change({ type: "season", season, lastEpisode: aired.length })}>
            Mark season as watched
          </Button>
        </span>
      )}

      <div className="w-full min-w-0">
        {list?.episodes.length === 0 ? (
          <p className="rounded-card px-6 py-5 raised">TMDB has no episodes of this season yet.</p>
        ) : list ? (
          <ol className="rounded-card p-2 raised">
            {list.episodes.map((episode) => {
              const { seasonNumber, episodeNumber } = episode;
              const isSeen = isWatched(tracked, episode);
              const isNext = seasonNumber === nextEpisode?.seasonNumber && episodeNumber === nextEpisode.episodeNumber;
              const isLater = !isSpecials && first !== undefined && episodeNumber > first.episodeNumber;
              const isJustMarked = isSeen && justMarked === episodeNumber;
              return (
                <EpisodeRow
                  key={episodeNumber}
                  episode={episode}
                  isWatched={isSeen}
                  isNext={isNext}
                  isJustMarked={isJustMarked}
                  onMark={() => {
                    setJustMarked(isSeen ? null : episodeNumber);
                    change({ type: "episodes", season, episodes: [episodeNumber], watched: !isSeen });
                  }}
                  onUpToHere={
                    isLater && episode.isAired && (!isSeen || isJustMarked)
                      ? () => change({ type: "upTo", season, episode: episodeNumber })
                      : undefined
                  }
                />
              );
            })}
          </ol>
        ) : problem ? (
          <Notice
            isProblem
            title="These episodes can't be shown"
            action={
              <Button look="second" onClick={() => void refresh()}>
                Try again
              </Button>
            }
          >
            {problem}
          </Notice>
        ) : (
          <PageLoading />
        )}
      </div>
    </section>
  );
}
