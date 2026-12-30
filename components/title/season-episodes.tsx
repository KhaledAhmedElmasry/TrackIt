"use client";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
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
  // The specials come last
  const seasons = [...(details.seasonsSummary ?? [])].sort(
    (a, b) => Number(a.seasonNumber === 0) - Number(b.seasonNumber === 0)
  );
  const isSpecials = season === 0;

  const aired = list?.episodes.filter(({ isAired }) => isAired) ?? [];
  const watched = aired.filter((episode) => isWatched(tracked, episode)).length;
  const toCome = (list?.episodes.length ?? 0) - aired.length;
  const first = firstUnwatched(tracked, list);

  return (
    <section aria-label="Episodes" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="relative">
          <select
            aria-label="Season"
            value={season}
            onChange={(event) => onSeason(Number(event.target.value))}
            className="h-[46px] max-w-[70vw] cursor-pointer appearance-none truncate raised rounded-control pr-12 pl-5 font-bold text-[17px] transition-[filter] duration-[140ms] hover:brightness-125"
          >
            {seasons.map(({ seasonNumber }) => (
              <option key={seasonNumber} value={seasonNumber}>
                {seasonNumber === 0 ? "Specials" : `Season ${seasonNumber}`}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center">
            <Icon name="down" size={18} />
          </span>
        </span>
        {list && (
          <span className="text-[15px] text-info">
            {isSpecials
              ? "Specials do not count toward the series."
              : toCome > 0
                ? `${watched} of ${aired.length} aired watched, ${toCome} still to come`
                : `${watched} of ${aired.length} watched`}
          </span>
        )}
        {!isSpecials && watched < aired.length && (
          <span className="ml-auto">
            <Button look="second" onClick={() => change({ type: "season", season, lastEpisode: aired.length })}>
              Mark season as watched
            </Button>
          </span>
        )}
      </div>

      {list ? (
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-3 min-[1800px]:grid-cols-[repeat(2,minmax(0,1fr))] min-[1800px]:gap-x-6">
          {list.episodes.map((episode) => {
            const { seasonNumber, episodeNumber } = episode;
            const isSeen = isWatched(tracked, episode);
            const isNext = seasonNumber === nextEpisode?.seasonNumber && episodeNumber === nextEpisode.episodeNumber;
            const isBehind = !isSpecials && !isSeen && first !== undefined && episodeNumber > first.episodeNumber;
            return (
              <EpisodeRow
                key={episodeNumber}
                episode={episode}
                isWatched={isSeen}
                isNext={isNext}
                onMark={() => change({ type: "episodes", season, episodes: [episodeNumber], watched: !isSeen })}
                onUpToHere={
                  isBehind && episode.isAired ? () => change({ type: "upTo", season, episode: episodeNumber }) : undefined
                }
              />
            );
          })}
        </ol>
      ) : problem ? (
        <Notice
          isProblem
          title="These episodes can not be shown"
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
    </section>
  );
}
