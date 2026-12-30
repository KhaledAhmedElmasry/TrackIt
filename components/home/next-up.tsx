import { Button, ButtonLink } from "@/components/ui/button";
import { useBigPicture } from "@/lib/client/big-picture";
import { hrefOf, nextInWords, type Series } from "./series";

/** The series to go on with, large on its picture, which lies behind the page. */
export function NextUp({ series, onWatched }: { series: Series; onWatched: () => void }) {
  useBigPicture(series.backdropPath);
  return (
    <section
      aria-label="Next to watch"
      className="beside-search flex min-h-[290px] flex-col justify-end md:min-h-[360px] lg:min-h-[440px]"
    >
      <h2
        dir="auto"
        className="line-clamp-2 max-w-[900px] text-left font-bold text-[36px] leading-[1.1] tracking-[-0.8px] wrap-anywhere md:text-[46px] lg:text-[58px]"
      >
        {series.title}
      </h2>
      <p className="mt-2.5 line-clamp-2 max-w-[900px] wrap-anywhere md:text-lg">{nextInWords(series)}</p>
      <div className="mt-[22px] flex flex-wrap gap-3.5">
        {series.episodes[0]?.isAired && (
          <Button icon="tick" onClick={onWatched}>
            Mark as watched
          </Button>
        )}
        <ButtonLink href={hrefOf(series)} look="glass">
          Episodes
        </ButtonLink>
      </div>
    </section>
  );
}
