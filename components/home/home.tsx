"use client";

import { useAuth } from "@/components/auth/auth-context";
import { ButtonLink } from "@/components/ui/button";
import { LoadProblem } from "@/components/ui/load-problem";
import { EmptyState, PageLoading } from "@/components/ui/page";
import { useSinglePress } from "@/lib/client/double-press";
import { useHome } from "@/lib/client/use-titles";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { LIST_NAMES } from "@/lib/utils/title-text";
import { ComingSoon } from "./coming-soon";
import { ListLinks } from "./list-links";
import { NextUp } from "./next-up";
import type { Series } from "./series";
import { WatchingNow } from "./watching-now";
import { Welcome } from "./welcome";

export function Home() {
  const { user, isLoading } = useAuth();
  const { home, problem, markNext, refresh } = useHome();

  if (!user) return isLoading ? <PageLoading /> : <Welcome />;
  return (
    <>
      <h1 className="sr-only">Home</h1>
      {home ? (
        <Summary home={home} markNext={markNext} />
      ) : problem ? (
        <LoadProblem onRetry={() => void refresh()}>{problem}</LoadProblem>
      ) : (
        <PageLoading />
      )}
    </>
  );
}

function Summary({ home, markNext }: { home: HomeSummary; markNext: (series: Series) => void }) {
  const { nowShowing, upcoming, counts } = home;
  const once = useSinglePress();
  // What can be watched now goes before what has not aired
  const first = nowShowing.find(({ episodes: [next] }) => next?.isAired) ?? nowShowing[0];

  if (!first && Object.values(counts).every((count) => count === 0)) {
    return (
      <EmptyState
        icon="lists"
        title="Your lists are empty"
        text="Add the movies and series you watch, or want to watch. What comes next in each of them shows up here."
      >
        <ButtonLink href="/search" icon="search">
          Find a title
        </ButtonLink>
      </EmptyState>
    );
  }

  // The second half of a double press must not mark whatever has moved under it
  return (
    <div className="flex flex-col gap-8">
      {first ? (
        <>
          <NextUp series={first} onWatched={() => once("first", () => markNext(first))} />
          <WatchingNow
            series={nowShowing}
            first={first}
            onWatched={(series, place) => once(place, () => markNext(series))}
          />
        </>
      ) : (
        <NothingStarted hasWaiting={counts.want_to_watch > 0} />
      )}
      <div className="grid gap-8 md:gap-x-[22px] lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <ComingSoon episodes={upcoming} />
        <ListLinks counts={counts} />
      </div>
    </div>
  );
}

function NothingStarted({ hasWaiting }: { hasWaiting: boolean }) {
  return (
    <EmptyState
      icon="series"
      title="No series is in progress"
      text="Mark the first episode of a series as watched, and the next one shows up here."
    >
      {hasWaiting ? (
        <ButtonLink href="/lists?tab=want_to_watch">Pick from {LIST_NAMES.want_to_watch}</ButtonLink>
      ) : (
        <ButtonLink href="/search" icon="search">
          Find a title
        </ButtonLink>
      )}
    </EmptyState>
  );
}
