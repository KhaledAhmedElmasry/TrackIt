import Link from "next/link";
import { episodeInWords, type Upcoming } from "@/components/coming-soon/upcoming";
import { Section } from "@/components/ui/page";
import { airsWhen } from "@/lib/utils/dates";
import { hrefOf } from "./series";

const AT_MOST = 4;

/** The next few episodes that have a date. All of them have a page of their own. */
export function ComingSoon({ episodes }: { episodes: Upcoming[] }) {
  return (
    <Section
      title="Coming soon"
      actions={
        episodes.length > AT_MOST && (
          <Link
            href="/coming-soon"
            className="-my-2.5 flex min-h-11 items-center rounded-control font-bold quiet hover:text-text"
          >
            Show all
          </Link>
        )
      }
    >
      {episodes.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line/80 rounded-card px-[22px] py-2 raised">
          {episodes.slice(0, AT_MOST).map((episode) => (
            <li key={episode.tmdbId}>
              <Link
                href={hrefOf(episode)}
                className="group flex min-h-[74px] items-center gap-[18px] rounded-control py-2.5 transition-[scale] duration-[140ms] active:scale-[0.985]"
              >
                <span className="w-[78px] shrink-0 font-bold">{airsWhen(episode.airDate)}</span>
                <span className="min-w-0">
                  <span
                    dir="auto"
                    className="line-clamp-2 text-left font-bold leading-snug wrap-anywhere underline-offset-4 group-hover:underline"
                  >
                    {episode.title}
                  </span>
                  <span className="block quiet text-sm">{episodeInWords(episode)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card px-[22px] py-5 raised">
          No dates yet. New episodes of the series you are notified about show up here.
        </p>
      )}
    </Section>
  );
}
