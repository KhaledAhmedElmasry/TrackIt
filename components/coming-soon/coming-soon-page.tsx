"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/auth-context";
import { SignInFirst } from "@/components/auth/first-steps";
import { hrefOf } from "@/components/home/series";
import { ButtonLink } from "@/components/ui/button";
import { LoadProblem } from "@/components/ui/load-problem";
import { EmptyState, Page, PageLoading, Section } from "@/components/ui/page";
import { Poster } from "@/components/ui/poster";
import { useBigPicture } from "@/lib/client/big-picture";
import { useHome } from "@/lib/client/use-titles";
import { airsWhen } from "@/lib/utils/dates";
import { byWhen, episodeInWords, type Upcoming } from "./upcoming";

/** Every new episode that has a date, of the series the viewer is notified about. */
export function ComingSoonPage() {
  const { user, isLoading } = useAuth();
  const { home, problem, refresh } = useHome();
  useBigPicture(home?.upcoming[0]?.backdropPath);

  return (
    <Page title="Coming soon" isBesideCorner>
      {home ? (
        <Episodes episodes={home.upcoming} />
      ) : !user && !isLoading ? (
        <SignInFirst text="New episodes of your series are listed here before they air." />
      ) : problem ? (
        <LoadProblem onRetry={() => void refresh()}>{problem}</LoadProblem>
      ) : (
        <PageLoading />
      )}
    </Page>
  );
}

function Episodes({ episodes }: { episodes: Upcoming[] }) {
  if (episodes.length === 0) {
    return (
      <EmptyState
        title="No new episodes have a date yet"
        text="When TMDB has the date of a new episode, it shows up here. This is for the series you are notified about."
      >
        <ButtonLink href="/lists">Open My lists</ButtonLink>
      </EmptyState>
    );
  }

  const { today, thisWeek, later } = byWhen(episodes);
  return (
    <div className="flex flex-col gap-7 md:gap-[34px]">
      {today.length > 0 && (
        <Section title="Today">
          <ul className="grid gap-4 md:grid-cols-[repeat(auto-fill,minmax(clamp(300px,30vw,520px),1fr))] md:gap-[22px]">
            {today.map((episode) => (
              <li key={episode.tmdbId}>
                <LargeCard episode={episode} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {thisWeek.length > 0 && <Rows title="This week" episodes={thisWeek} />}
      {later.length > 0 && <Rows title="Later" episodes={later} />}
    </div>
  );
}

function LargeCard({ episode }: { episode: Upcoming }) {
  return (
    <Link
      href={hrefOf(episode)}
      className="picture relative flex aspect-video flex-col justify-end rounded-card bg-surface p-5 transition-[translate] duration-[140ms] hover:-translate-y-[5px] hover:picture-lit focus-visible:picture-lit"
    >
      <span className="absolute inset-0 overflow-hidden rounded-[inherit]">
        <Poster path={episode.backdropPath} mediaType="tv" kind="wide" />
        <span className="absolute inset-0 foot-shade" />
      </span>
      <span dir="auto" className="relative z-10 line-clamp-2 text-left title-box wrap-anywhere">
        {episode.title}
      </span>
      <span className="relative z-10 mt-1.5">{episodeInWords(episode)}</span>
    </Link>
  );
}

function Rows({ title, episodes }: { title: string; episodes: Upcoming[] }) {
  return (
    <Section title={title}>
      <ul className="rounded-card p-2 raised">
        {episodes.map((episode) => (
          <li key={episode.tmdbId}>
            <Link
              href={hrefOf(episode)}
              className="grid min-h-20 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 rounded-item p-2.5 transition-[background-color,scale] duration-[140ms] hover:bg-text/8 active:scale-[0.985] md:min-h-[88px] md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-x-[18px] md:pr-5"
            >
              <span className="relative block aspect-video h-15 max-md:row-span-2 overflow-hidden rounded-inner bg-deep/50 md:h-17">
                <Poster path={episode.backdropPath} mediaType="tv" kind="still" />
              </span>
              <span className="max-md:self-end">
                <span dir="auto" className="line-clamp-2 text-left font-bold leading-snug wrap-anywhere">
                  {episode.title}
                </span>
                <span className="block quiet text-sm">{episodeInWords(episode)}</span>
              </span>
              {/* Under the episode on a phone, so the name has the whole width */}
              <span className="font-medium text-sm max-md:self-start md:text-base">{airsWhen(episode.airDate)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
