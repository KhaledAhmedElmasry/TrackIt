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
  /** It was marked a moment ago. */
  isJustMarked: boolean;
  /** Marks this one with everything before it. Left out when nothing before it is missing. */
  onUpToHere?: () => void;
}

/** One episode in the box of its season. The next one to watch is larger and lighter. */
export function EpisodeRow({ episode, isWatched, isNext, isJustMarked, onMark, onUpToHere }: EpisodeRowProps) {
  const { episodeNumber, name, overview, stillPath, runtime, airDate, isAired } = episode;
  return (
    <li
      aria-current={isNext || undefined}
      className="group relative flex min-h-[76px] items-center gap-3.5 rounded-item py-2 pr-1 pl-2 aria-current:lighter md:min-h-[88px] md:gap-[18px] md:py-2.5 md:pr-3 md:pl-2.5"
    >
      <span className="relative block aspect-video h-[58px] shrink-0 overflow-hidden rounded-inner bg-deep/50 group-aria-current:h-[74px] md:h-[68px] md:group-aria-current:h-[92px]">
        <Poster path={stillPath} mediaType="tv" kind="still" />
      </span>
      <div className="flex min-w-0 flex-1 gap-x-6 max-lg:flex-col lg:items-center">
        <div className="min-w-0 flex-1">
          <p className="flex gap-1 font-bold leading-snug group-aria-current:text-lg">
            <span className="shrink-0 tabular-nums">{episodeNumber}.</span>
            <span dir="auto" className="line-clamp-2 text-left wrap-anywhere">
              {name}
            </span>
          </p>
          {overview && (
            <p dir="auto" className="mt-0.5 line-clamp-2 max-w-[760px] text-left quiet text-sm wrap-anywhere max-md:hidden">
              {overview}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-x-5 text-sm max-lg:flex-wrap">
          {onUpToHere && (
            <button
              type="button"
              onClick={onUpToHere}
              // In every row it would be too much: the mouse or the keyboard brings it, or the mark itself
              className={`min-h-11 rounded-control font-bold underline underline-offset-4 max-lg:order-1 max-lg:-my-2 ${
                isJustMarked
                  ? ""
                  : "transition-opacity duration-[140ms] pointer-coarse:hidden pointer-fine:opacity-0 focus-visible:opacity-100 pointer-fine:group-hover:opacity-100"
              }`}
            >
              Watched up to here
            </button>
          )}
          {!isAired ? (
            <p className="font-bold">{airDate ? `Airs ${shortDate(airDate)}` : "No date yet"}</p>
          ) : (
            runtime && <p className="quiet tabular-nums">{minutesText(runtime)}</p>
          )}
        </div>
      </div>
      {isAired ? (
        <WatchedMark isWatched={isWatched} name={`Episode ${episodeNumber}, ${name}`} onPress={onMark} />
      ) : (
        <span className="flex size-11 shrink-0 items-center justify-center">
          <span className="size-[30px] rounded-full border-2 border-line border-dashed" />
        </span>
      )}
    </li>
  );
}
