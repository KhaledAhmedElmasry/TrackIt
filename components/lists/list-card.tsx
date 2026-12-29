import { PosterCard } from "@/components/ui/poster-card";
import type { Library } from "@/lib/client/title-changes";
import { describeTitle, startSentence, yearsText } from "@/lib/utils/title-text";

const PUT_AWAY = { on_hold: "On hold", dropped: "Dropped" } as const;

/** One title of a list, with its rating and whether it was put away. */
export function ListCard({ title }: { title: Library["items"][number] }) {
  const { tmdbId, mediaType, rating, override, minimalSnapshot: info } = title;
  return (
    <PosterCard
      tmdbId={tmdbId}
      mediaType={mediaType}
      title={info.title}
      posterPath={info.posterPath}
      detail={startSentence(yearsText(info.yearRange)) || describeTitle(mediaType, info.yearRange)}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 aspect-2/3 font-bold text-sm">
        {rating !== null && rating !== undefined && (
          <span className="absolute top-2.5 right-2.5 rounded-control bg-deep/85 px-2.5 py-1 text-main">
            <span className="sr-only">My rating: </span>
            <span>{rating}</span>
          </span>
        )}
        {override && (
          <span className="absolute bottom-2.5 left-2.5 rounded-control bg-deep/85 px-2.5 py-1">
            {PUT_AWAY[override]}
          </span>
        )}
      </span>
    </PosterCard>
  );
}
