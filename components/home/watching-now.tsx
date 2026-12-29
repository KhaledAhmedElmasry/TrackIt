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
        <ul className="grid gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] md:gap-x-[22px] md:gap-y-6">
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
      className={`group relative grid grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-item bg-surface p-2.5 md:grid-cols-[minmax(0,1fr)_auto] md:gap-y-2.5 md:bg-transparent md:p-0 ${
        isInFirstCard ? "max-md:hidden" : ""
      }`}
    >
      <span className="relative block aspect-video overflow-hidden rounded-control bg-surface max-md:bg-raised md:col-span-2 md:rounded-card">
        <Poster path={still ?? backdropPath} mediaType="tv" kind={still ? "still" : "wide"} />
        {totalEpisodes !== null && (
          <span className="absolute inset-x-0 bottom-0 max-md:hidden">
            <ProgressBar look="edge" done={watchedCount} all={totalEpisodes} />
          </span>
        )}
      </span>
      <div className="min-w-0">
        {/* The link reaches over the whole card */}
        <Link
          href={hrefOf(series)}
          dir="auto"
          className="block truncate text-left font-bold transition-colors after:absolute after:inset-0 after:rounded-card group-hover:text-main"
        >
          {title}
        </Link>
        <p className="mt-0.5 truncate text-info text-sm">{progressInWords(series)}</p>
        {totalEpisodes !== null && (
          <span className="mt-2 block md:hidden">
            <ProgressBar done={watchedCount} all={totalEpisodes} />
          </span>
        )}
      </div>
      {next?.isAired && (
        <span className="relative z-10 md:-mr-2">
          <WatchedMark isWatched={false} name={`Mark ${title} ${shortName(next)} as watched`} onPress={onWatched} />
        </span>
      )}
    </li>
  );
}
