"use client";

import { createContext, type ReactNode, use, useMemo, useState } from "react";

interface Search {
  /** What is in the search bar. */
  query: string;
  setQuery: (query: string) => void;
}

export const SearchContext = createContext<Search>({ query: "", setQuery: () => {} });

/** What is typed in the bar at the top, for the page with the results. */
export function SearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const search = useMemo(() => ({ query, setQuery }), [query]);
  return <SearchContext value={search}>{children}</SearchContext>;
}

export const useSearch = () => use(SearchContext);
