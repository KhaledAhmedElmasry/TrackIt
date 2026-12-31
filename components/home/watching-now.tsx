import Link from "next/link";
import { ProgressBar, WatchedMark } from "@/components/ui/marks";
import { Section } from "@/components/ui/page";
import { Poster } from "@/components/ui/poster";
import { hrefOf, progressInWords, type Series, shortName } from "./series";

interface WatchingNowProps {
  series: Series[];
  /** The one in the large card. A phone does not show it twice. */
  first: Series;
  onWatched: (series: Series, place: number) => void;
}

/** Every series in progress: cards in a wide window, rows on a phone. */
export function WatchingNow({ series, first, onWatched }: WatchingNowProps) {
  return (
    <div className={series.length === 1 ? "max-md:hidden" : ""}>
      <Section title="Watching now">
        <ul className="grid gap-3 md:grid-cols-[repeat(auto-fill,minmax(clamp(240px,17vw,380px),1fr))] md:gap-6">
          {series.map((one, place) => (
            <SeriesCard key={one.id} series={one} isInFirstCard={one === first} onWatched={() => onWatched(one, place)} />
          ))}
        </ul>
      </Section>
    </div>
  );
}

interface SeriesCardProps {
  series: Series;
  isInFirstCard: boolean;
  onWatched: () => void;
}

function SeriesCard({ series, isInFirstCard, onWatched }: SeriesCardProps) {
  const { title, episodes, backdropPath, watchedCount, totalEpisodes } = series;
  const [next] = episodes;
  const still = next?.stillPath;
  return (
    <li
      className={`group relative grid grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-item p-2.5 transition-[translate] duration-[140ms] max-md:raised md:grid-cols-1 md:gap-y-3 md:p-0 md:hover:-translate-y-[5px] ${
        isInFirstCard ? "max-md:hidden" : ""
      }`}
    >
      <span className="relative block aspect-video overflow-hidden rounded-inner bg-surface md:picture md:rounded-item">
        <Poster path={still ?? backdropPath} mediaType="tv" kind={still ? "still" : "wide"} />
        {totalEpisodes !== null && (
          <span className="absolute inset-x-3 bottom-[11px] max-md:hidden">
            <ProgressBar look="edge" done={watchedCount} all={totalEpisodes} />
          </span>
        )}
      </span>
      <div className="min-w-0">
        {/* The link reaches over the whole card */}
        <Link
          href={hrefOf(series)}
          dir="auto"
          className="line-clamp-2 text-left font-bold leading-snug wrap-anywhere transition-colors after:absolute after:inset-0 after:rounded-item group-hover:text-main"
        >
          {title}
        </Link>
        <p className="mt-0.5 truncate quiet text-sm">{progressInWords(series)}</p>
        {totalEpisodes !== null && (
          <span className="mt-2 block md:hidden">
            <ProgressBar done={watchedCount} all={totalEpisodes} />
          </span>
        )}
      </div>
      {next?.isAired && (
        <span className="relative z-10 md:absolute md:top-[9px] md:right-[9px]">
          <WatchedMark isWatched={false} name={`Mark ${title} ${shortName(next)} as watched`} onPress={onWatched} isOnPicture />
        </span>
      )}
    </li>
  );
}
