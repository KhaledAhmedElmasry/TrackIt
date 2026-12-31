import Link from "next/link";
import { Section } from "@/components/ui/page";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { airsWhen, dateTile } from "@/lib/utils/dates";
import { hrefOf, shortName } from "./series";

type Upcoming = HomeSummary["upcoming"][number];

/** The next episodes that have a date, of the series the viewer is notified about. */
export function ComingSoon({ episodes }: { episodes: Upcoming[] }) {
  return (
    <Section title="Coming soon">
      {episodes.length > 0 ? (
        <ul className="flex flex-col gap-3.5">
          {episodes.map((episode) => (
            <li key={episode.tmdbId}>
              <ComingEpisode episode={episode} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="raised rounded-item px-5 py-4 text-[15px]">
          No dates yet. New episodes of the series you are notified about show up here.
        </p>
      )}
    </Section>
  );
}

function ComingEpisode({ episode }: { episode: Upcoming }) {
  const { month, day } = dateTile(episode.airDate);
  return (
    <Link
      href={hrefOf(episode)}
      className="flex items-center raised gap-4 rounded-item py-2.5 pr-4 pl-2.5 transition-[filter,scale] duration-[140ms] hover:brightness-125 active:scale-[0.985] md:gap-[18px] md:pr-6"
    >
      <span className="flex size-[58px] shrink-0 flex-col items-center justify-center pressed rounded-inner font-bold leading-tight">
        <span className="text-[13px]">{month}</span>
        <span className="text-[22px]">{day}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span dir="auto" className="line-clamp-2 text-left font-bold leading-snug wrap-anywhere">
          {episode.title}
        </span>
        <span className="mt-0.5 block quiet text-sm">{shortName(episode)}</span>
      </span>
      <span className="shrink-0 text-sm">{airsWhen(episode.airDate)}</span>
    </Link>
  );
}
