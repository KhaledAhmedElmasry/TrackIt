import { WatchedMark } from "@/components/ui/marks";
import { Section } from "@/components/ui/page";
import { PosterCard, PosterRow } from "@/components/ui/poster-card";
import { progressInWords, type Series, shortName } from "./series";

interface WatchingProps {
  series: Series[];
  onWatched: (series: Series, place: number) => void;
}

/** Every series in progress, with how much of it is watched. */
export function Watching({ series, onWatched }: WatchingProps) {
  return (
    <Section title="Watching">
      <PosterRow>
        {series.map((one, place) => {
          const [next] = one.episodes;
          return (
            <PosterCard
              key={one.id}
              tmdbId={one.tmdbId}
              mediaType="tv"
              title={one.title}
              posterPath={one.posterPath}
              detail={progressInWords(one)}
              progress={one.totalEpisodes === null ? undefined : { done: one.watchedCount, all: one.totalEpisodes }}
            >
              {next?.isAired && (
                // With a mouse or the keyboard. A finger has the large cards for it
                <span className="absolute top-1.5 right-1.5 rounded-full opacity-0 transition-opacity duration-[140ms] on-picture group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:hidden">
                  <WatchedMark
                    isWatched={false}
                    name={`Mark ${one.title} ${shortName(next)} as watched`}
                    onPress={() => onWatched(one, place)}
                  />
                </span>
              )}
            </PosterCard>
          );
        })}
      </PosterRow>
    </Section>
  );
}
