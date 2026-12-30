import { WatchedMark } from "@/components/ui/marks";
import { Poster } from "@/components/ui/poster";
import type { TmdbEpisodeSummary } from "@/lib/services/tmdb.service";
import { shortDate } from "@/lib/utils/dates";
import { minutesText } from "@/lib/utils/title-text";

interface EpisodeRowProps {
  episode: TmdbEpisodeSummary;
  isWatched: boolean;
  /** It is the next one to watch. */
  isNext: boolean;
  onMark: () => void;
  /** Marks this one with everything before it. Left out when nothing before it is missing. */
  onUpToHere?: () => void;
}

/** Quiet words. On the lighter row they would be too dark to read. */
const QUIET = "text-info group-aria-current:text-text";

/** One episode, in the shape of Forgaya's. A phone shows it without the description. */
export function EpisodeRow({ episode, isWatched, isNext, onMark, onUpToHere }: EpisodeRowProps) {
  const { episodeNumber, name, overview, stillPath, runtime, airDate, isAired } = episode;
  return (
    <li
      aria-current={isNext || undefined}
      className="group relative flex min-h-[84px] items-center raised rounded-item border border-transparent py-2.5 pr-1.5 pl-3 aria-current:border-main/45 md:pr-3.5 md:pl-0"
    >
      {isNext && <span className="absolute -left-px h-[52px] w-1 rounded-full bg-main" />}
      <span aria-hidden="true" className={`w-16 shrink-0 text-center font-bold text-xl max-md:hidden ${QUIET}`}>
        {episodeNumber}
      </span>
      <span className="relative block h-16 w-[114px] shrink-0 overflow-hidden rounded-inner bg-deep/50">
        <Poster path={stillPath} mediaType="tv" kind="still" />
      </span>
      <div className="mx-3.5 flex min-w-0 flex-1 justify-between gap-x-6 max-lg:flex-col md:mx-5 lg:self-start lg:pt-1">
        <div className="min-w-0 max-w-[640px]">
          <p className="flex gap-1 font-bold text-[15px] leading-[22px] md:text-[17px]">
            <span className="shrink-0 md:hidden">{episodeNumber}.</span>
            <span dir="auto" className="line-clamp-2 text-left wrap-anywhere">
              {name}
            </span>
          </p>
          {overview && (
            <p dir="auto" className="line-clamp-2 text-left text-sm text-text/75 leading-[19px] wrap-anywhere max-md:hidden">
              {overview}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col whitespace-nowrap text-sm leading-[22px] max-lg:flex-row max-lg:flex-wrap max-lg:items-center max-lg:gap-x-4 lg:items-end">
          {!isAired ? (
            <p className="font-bold">{airDate ? `Airs ${shortDate(airDate)}` : "No date yet"}</p>
          ) : (
            runtime && <p className={QUIET}>{minutesText(runtime)}</p>
          )}
          {onUpToHere && (
            <button
              type="button"
              onClick={onUpToHere}
              className="min-h-11 rounded-control font-bold text-main transition-colors hover:text-text max-lg:-my-2.5 lg:min-h-7"
            >
              Watched up to here
            </button>
          )}
        </div>
      </div>
      {isAired ? (
        <WatchedMark isWatched={isWatched} name={`Episode ${episodeNumber}, ${name}`} onPress={onMark} />
      ) : (
        <span className="flex size-11 shrink-0 items-center justify-center">
          <span className="size-[30px] rounded-full border-2 border-line border-dashed md:size-[26px]" />
        </span>
      )}
    </li>
  );
}
