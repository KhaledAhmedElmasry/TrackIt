"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { SignInFirst } from "@/components/auth/first-steps";
import { ButtonLink } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { DropDown } from "@/components/ui/drop-down";
import { LoadProblem } from "@/components/ui/load-problem";
import { EmptyState, Page, PageLoading } from "@/components/ui/page";
import { PosterGrid } from "@/components/ui/poster-card";
import type { Library } from "@/lib/client/title-changes";
import { useLibrary } from "@/lib/client/use-titles";
import type { MediaType, WatchStatus } from "@/lib/models/types";
import { LIST_NAMES } from "@/lib/utils/title-text";
import { ListCard } from "./list-card";
import { LISTS } from "./list-order";

type Kind = "all" | MediaType;

const KINDS = [
  { value: "all", label: "Everything" },
  { value: "movie", label: "Movies" },
  { value: "tv", label: "Series" },
] as const;

const EMPTY: Record<WatchStatus, string> = {
  currently_watching: "A series comes here when you mark its first episode as watched.",
  want_to_watch: "Find a movie or a series, and add it to watch later.",
  watched: "Movies you have seen and series you have finished come here.",
};

/** Which list an address asks for. "watching" is how older links say it. */
const listIn = (tab: string | null): WatchStatus => LISTS.find((list) => list === tab) ?? "currently_watching";

export function Lists() {
  const { user, isLoading: isSigningIn } = useAuth();
  const { library, problem, refresh } = useLibrary();

  return (
    <Page title="My lists" isBesideCorner>
      {library ? (
        <Shelves library={library} />
      ) : !user && !isSigningIn ? (
        <SignInFirst text="Your lists are in your account." />
      ) : problem ? (
        <LoadProblem onRetry={() => void refresh()}>{problem}</LoadProblem>
      ) : (
        <PageLoading />
      )}
    </Page>
  );
}

function Shelves({ library }: { library: Library }) {
  const list = listIn(useSearchParams().get("tab"));
  const [kind, setKind] = useState<Kind>("all");

  const on = (one: WatchStatus) => library.items.filter(({ status }) => status === one);
  const all = on(list);
  const titles = all.filter(({ mediaType }) => kind === "all" || mediaType === kind);

  return (
    <>
      <div className="flex flex-col gap-x-6 gap-y-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <Choice
          label="List"
          options={LISTS.map((value) => ({ value, label: LIST_NAMES[value], count: on(value).length }))}
          value={list}
          // In the address, so the way back from a title leads to the same list
          onChange={(chosen) => window.history.replaceState(null, "", `/lists?tab=${chosen}`)}
        />
        <div className="flex items-center justify-between gap-5">
          <span className="quiet text-sm">{titles.length === 1 ? "1 title" : `${titles.length} titles`}</span>
          <DropDown label="What to show" options={KINDS} value={kind} onChange={setKind} />
        </div>
      </div>

      {titles.length > 0 ? (
        <PosterGrid>
          {titles.map((title) => (
            <ListCard key={`${title.mediaType}-${title.tmdbId}`} title={title} />
          ))}
        </PosterGrid>
      ) : all.length > 0 ? (
        <EmptyState
          title={`No ${kind === "movie" ? "movies" : "series"} in ${LIST_NAMES[list]}`}
          text="Choose Everything to see the whole list."
        />
      ) : (
        <EmptyState title={`Nothing in ${LIST_NAMES[list]} yet`} text={EMPTY[list]}>
          <ButtonLink href="/search" icon="search">
            Find a title
          </ButtonLink>
        </EmptyState>
      )}
    </>
  );
}
