import { Button, ButtonLink } from "@/components/ui/button";
import { Poster } from "@/components/ui/poster";
import { hrefOf, nextInWords, type Series } from "./series";

/** The large first card: the series to go on with. */
export function NextUp({ series, onWatched }: { series: Series; onWatched: () => void }) {
  return (
    <section
      aria-label="Next to watch"
      className="relative flex min-h-[250px] items-end overflow-hidden rounded-card bg-surface md:min-h-[clamp(270px,26vw,400px)]"
    >
      <Poster path={series.backdropPath} mediaType="tv" kind="large" isFirst />
      {/* The words can be read on any picture */}
      <span className="absolute inset-0 bg-linear-to-t from-background via-60% via-background/60 to-transparent" />
      <span className="absolute inset-0 bg-linear-to-r from-background/80 to-70% to-transparent max-md:hidden" />
      {/* The words cover nearly the whole picture on a phone, so all of it is darker there */}
      <span className="absolute inset-0 bg-background/55 md:hidden" />
      <div className="relative w-full p-5 md:p-8">
        <h2 dir="auto" className="line-clamp-2 text-left font-bold text-[28px] leading-tight wrap-anywhere md:text-[40px]">
          {series.title}
        </h2>
        <p className="mt-1.5 line-clamp-2 wrap-anywhere">{nextInWords(series)}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          {series.episodes[0]?.isAired && (
            <Button icon="tick" onClick={onWatched}>
              Mark as watched
            </Button>
          )}
          <ButtonLink href={hrefOf(series)} look="second">
            Episodes
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
