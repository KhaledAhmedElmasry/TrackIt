"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { Button, ButtonLink } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/notice";
import { EmptyState } from "@/components/ui/page";
import { PosterCard, PosterGrid } from "@/components/ui/poster-card";
import { apiErrorMessage } from "@/lib/client/api-error";
import { useCachedFetch } from "@/lib/client/cache";
import type { WatchStatus } from "@/lib/models/types";
import type { TmdbSearchResultItem } from "@/lib/services/tmdb.service";
import { describeTitle, LIST_NAMES } from "@/lib/utils/title-text";
import { useSearch } from "./search-context";
import { type Kind, useSearchResults } from "./use-search-results";

const KINDS = [
  { value: "all", label: "Everything" },
  { value: "movie", label: "Movies" },
  { value: "tv", label: "Series" },
] as const;

const keyOf = ({ mediaType, id }: { mediaType: string; id: number }) => `${mediaType}-${id}`;

const toNewTitle = ({ id, mediaType, title, posterPath, yearRange }: TmdbSearchResultItem) => ({
  tmdbId: id,
  mediaType,
  title,
  posterPath,
  yearRange,
});

/** Sends something to save. Gives back what went wrong, or null. */
async function post(url: string, body: object): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    return apiErrorMessage(await response.json().catch(() => null), "Please try again.");
  } catch {
    return "Check your connection.";
  }
}

export function SearchResults() {
  const { user } = useAuth();
  const { query } = useSearch();

  if (!user) {
    return (
      <EmptyState icon="search" title="Sign in to search" text="Your lists and your search need an account.">
        <ButtonLink href="/login">Sign in</ButtonLink>
      </EmptyState>
    );
  }
  if (!user.hasTmdbKey) {
    return (
      <EmptyState icon="key" title="A free TMDB key is missing" text="Titles and posters come from TMDB, with your own key.">
        <ButtonLink href="/profile">Open Settings</ButtonLink>
      </EmptyState>
    );
  }
  return <Results query={query} userId={user.id} />;
}

function Results({ query, userId }: { query: string; userId: string }) {
  const [kind, setKind] = useState<Kind>("all");
  const { results, problem, isSearching } = useSearchResults(query, kind);
  const { listOf, add, saveProblem } = useMyLists(userId);
  /** The titles that are ticked, or null when nothing is being selected. */
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);

  const chosen = results.filter((title) => ticked?.has(keyOf(title)) && !listOf(title));
  const tick = (key: string) =>
    setTicked((before) => {
      const after = new Set(before);
      if (!after.delete(key)) after.add(key);
      return after;
    });

  if (!query.trim()) {
    return (
      <EmptyState
        icon="search"
        title="What are you looking for?"
        text="Type the name of a movie or a series. A year after the name finds the right one faster."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Choice label="What to show" options={KINDS} value={kind} onChange={setKind} isQuietOnPhone />
        <span role="status" className="text-[15px] text-info max-md:hidden">
          {isSearching ? "Searching" : `${results.length} ${results.length === 1 ? "result" : "results"}`}
        </span>
        {results.length > 0 && (
          <div className="ml-auto">
            <Button look="second" onClick={() => setTicked(ticked ? null : new Set())}>
              {ticked ? "Cancel" : "Select several"}
            </Button>
          </div>
        )}
      </div>

      {problem && <Notice isProblem>{problem}</Notice>}
      {saveProblem && <Notice isProblem>{saveProblem}</Notice>}
      {!problem && !isSearching && results.length === 0 && (
        <EmptyState
          icon="search"
          title={`Nothing found for “${query.trim()}”`}
          text="Check the spelling, or try the English name."
        />
      )}

      <PosterGrid>
        {results.map((title) => {
          const key = keyOf(title);
          const list = listOf(title);
          return (
            <PosterCard
              key={key}
              tmdbId={title.id}
              mediaType={title.mediaType}
              title={title.title}
              posterPath={title.posterPath}
              detail={describeTitle(title.mediaType, title.yearRange)}
              note={list && LIST_NAMES[list]}
            >
              {list ? (
                <OnList />
              ) : ticked ? (
                <Tick title={title.title} isTicked={ticked.has(key)} onPress={() => tick(key)} />
              ) : (
                <AddMark title={title.title} onPress={() => add([title])} />
              )}
            </PosterCard>
          );
        })}
      </PosterGrid>

      {chosen.length > 0 && (
        <div className="fixed inset-x-4 bottom-28 z-20 mx-auto max-w-[360px] rounded-card border border-line bg-deep p-3 md:bottom-8 md:left-[250px]">
          <Button
            isWide
            icon="plus"
            onClick={() => {
              add(chosen);
              setTicked(null);
            }}
          >
            Add {chosen.length} to {LIST_NAMES.want_to_watch}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Which list each title is on, and a way to add more. A new one shows before it is saved. */
function useMyLists(userId: string) {
  const { data, refresh } = useCachedFetch<{
    items: Array<{ tmdbId: number; mediaType: string; status: WatchStatus }>;
  }>("/api/tracking", userId);
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [saveProblem, setSaveProblem] = useState<string | null>(null);

  const saved = new Map(data?.items.map((item) => [`${item.mediaType}-${item.tmdbId}`, item.status]));
  const listOf = (title: TmdbSearchResultItem): WatchStatus | undefined => {
    const key = keyOf(title);
    return saved.get(key) ?? (added.has(key) ? "want_to_watch" : undefined);
  };

  const add = async (titles: TmdbSearchResultItem[]) => {
    const keys = titles.map(keyOf);
    setSaveProblem(null);
    setAdded((before) => new Set([...before, ...keys]));

    const [first] = titles;
    const problem =
      titles.length === 1
        ? await post("/api/tracking", { ...toNewTitle(first), notify: first.mediaType === "tv" })
        : await post("/api/tracking/bulk", { action: "add_items", items: titles.map(toNewTitle) });

    if (problem) {
      const what = titles.length === 1 ? `${first.title} was` : `${titles.length} titles were`;
      setSaveProblem(`${what} not added. ${problem}`);
      setAdded((before) => new Set([...before].filter((key) => !keys.includes(key))));
    }
    // Several titles are added one by one, so some can be saved even after a problem
    void refresh();
  };

  return { listOf, add, saveProblem };
}

const CORNER = "absolute top-0.5 right-0.5 flex size-11 items-center justify-center";
const ROUND = "flex size-[30px] items-center justify-center rounded-full border";

function AddMark({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Add ${title} to ${LIST_NAMES.want_to_watch}`}
      title={LIST_NAMES.want_to_watch}
      onClick={onPress}
      className={`group/add rounded-full ${CORNER}`}
    >
      <span className={`${ROUND} border-line bg-deep/85 transition-colors group-hover/add:border-main group-hover/add:text-main`}>
        <Icon name="plus" size={18} />
      </span>
    </button>
  );
}

function OnList() {
  return (
    <span className={`pointer-events-none ${CORNER}`}>
      <span className={`${ROUND} border-main bg-main text-deep`}>
        <Icon name="tick" size={20} />
      </span>
    </span>
  );
}

/** Lies over the whole poster, so pressing it anywhere ticks it instead of opening it. */
function Tick({ title, isTicked, onPress }: { title: string; isTicked: boolean; onPress: () => void }) {
  return (
    <label className="absolute inset-0 rounded-card has-focus-visible:outline-2 has-focus-visible:outline-main has-focus-visible:outline-offset-2">
      <input type="checkbox" aria-label={title} checked={isTicked} onChange={onPress} className="sr-only" />
      <span className={CORNER}>
        <span className={`${ROUND} ${isTicked ? "border-main bg-main text-deep" : "border-text bg-deep/85"}`}>
          {isTicked && <Icon name="tick" size={20} />}
        </span>
      </span>
    </label>
  );
}
