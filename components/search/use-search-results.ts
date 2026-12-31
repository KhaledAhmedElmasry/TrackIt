"use client";

import { useEffect, useState } from "react";
import type { TmdbSearchResultItem } from "@/lib/services/tmdb.service";
import { apiErrorMessage } from "@/lib/client/api-error";

export type Kind = "all" | "movie" | "tv";

const WAIT_MS = 50;
const KEPT_SEARCHES = 100;
/** Answers of this visit, so going back to the results shows them at once. */
const kept = new Map<string, TmdbSearchResultItem[]>();

function keep(key: string, results: TmdbSearchResultItem[]) {
  if (kept.size >= KEPT_SEARCHES) kept.delete(kept.keys().next().value!);
  kept.set(key, results);
}

async function ask(words: string, kind: Kind, signal: AbortSignal): Promise<TmdbSearchResultItem[]> {
  const response = await fetch(`/api/tmdb/search?${new URLSearchParams({ q: words, type: kind })}`, { signal });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) throw new Error(apiErrorMessage(json, "The search did not work. Please try again."));
  return json.data.results;
}

interface Answer {
  key: string;
  results: TmdbSearchResultItem[];
  problem: string | null;
}

/** Searches while typing. The last results stay until the next ones are there. */
export function useSearchResults(query: string, kind: Kind) {
  const words = query.trim();
  const key = `${kind}:${words}`;
  const [answer, setAnswer] = useState<Answer | null>(null);
  /** Goes up when the same words are searched once more. */
  const [turn, setTurn] = useState(0);
  const searchAgain = () => {
    setAnswer(null);
    setTurn(turn + 1);
  };

  useEffect(() => {
    if (!words) return;
    const stop = new AbortController();
    const show = (results: TmdbSearchResultItem[], problem: string | null = null) => {
      if (!stop.signal.aborted) setAnswer({ key, results, problem });
    };
    const timer = setTimeout(
      () => {
        const known = kept.get(key);
        if (known) return show(known);
        ask(words, kind, stop.signal).then(
          (results) => {
            keep(key, results);
            show(results);
          },
          (error: Error) =>
            show([], error instanceof TypeError ? "The search did not work. Check your connection." : error.message)
        );
      },
      kept.has(key) ? 0 : WAIT_MS
    );
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [words, kind, key, turn]);

  if (!words) return { results: [], problem: null, isSearching: false, searchAgain };
  const known = kept.get(key);
  if (known) return { results: known, problem: null, isSearching: false, searchAgain };
  const isAnswered = answer?.key === key;
  return {
    results: answer?.results ?? [],
    problem: isAnswered ? answer.problem : null,
    isSearching: !isAnswered,
    searchAgain,
  };
}
