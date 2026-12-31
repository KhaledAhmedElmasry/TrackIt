"use client";

import { createContext, type ReactNode, use, useMemo, useRef, useState } from "react";

interface Search {
  /** What is in the search bar. */
  query: string;
  setQuery: (query: string) => void;
  /** The results are being opened by typing. False when they were on their way already. */
  startOpening: () => boolean;
  /** A page has opened. True when it was opened by typing. */
  endOpening: () => boolean;
}

export const SearchContext = createContext<Search>({
  query: "",
  setQuery: () => {},
  startOpening: () => true,
  endOpening: () => false,
});

/** What is typed in the search, for each place that shows its bar and for the page with the results. */
export function SearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const isOpening = useRef(false);
  const search = useMemo(() => {
    const change = (to: boolean) => {
      const before = isOpening.current;
      isOpening.current = to;
      return before;
    };
    return { query, setQuery, startOpening: () => !change(true), endOpening: () => change(false) };
  }, [query]);
  return <SearchContext value={search}>{children}</SearchContext>;
}

export const useSearch = () => use(SearchContext);
