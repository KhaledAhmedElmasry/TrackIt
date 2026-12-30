"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSearch } from "./search-context";

const PAGE = "/search";
const LABEL = "Search movies and series";

const addressOf = (query: string) => (query.trim() ? `${PAGE}?q=${encodeURIComponent(query)}` : PAGE);
const readAddress = () => new URLSearchParams(window.location.search).get("q") ?? "";

/**
 * The search at the top of the site. Typing opens the results, and from then on the
 * address follows what is typed without adding steps back.
 */
export function SearchBar() {
  const { query, setQuery } = useSearch();
  const pathname = usePathname();
  const router = useRouter();
  const box = useRef<HTMLInputElement>(null);
  /** The results were asked for here, and have not opened yet. */
  const isOpening = useRef(false);
  const isOpen = pathname === PAGE;

  const arrive = useEffectEvent(() => {
    const isFromHere = isOpening.current;
    isOpening.current = false;

    if (!isOpen) {
      setQuery("");
    } else if (isFromHere) {
      // More was typed while the page was opening
      window.history.replaceState(null, "", addressOf(query));
    } else {
      setQuery(readAddress());
      if (!readAddress()) box.current?.focus();
    }
  });
  useEffect(() => arrive(), [pathname]);

  const open = (words: string) => {
    isOpening.current = true;
    router.push(addressOf(words));
  };

  const type = (words: string) => {
    setQuery(words);
    if (isOpen) window.history.replaceState(null, "", addressOf(words));
    else if (words.trim() && !isOpening.current) open(words);
  };

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isOpen && query.trim()) open(query);
        // Puts the keyboard of a phone away, so the results can be seen
        box.current?.blur();
      }}
      className="group relative min-w-0 flex-1 lg:max-w-[380px]"
    >
      <span className="pointer-events-none absolute inset-y-0 left-[18px] z-10 flex items-center text-text/80 group-focus-within:text-main">
        <Icon name="search" size={20} />
      </span>
      <input
        ref={box}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        aria-label={LABEL}
        placeholder={LABEL}
        value={query}
        onChange={(event) => type(event.target.value)}
        className="glass-thick h-12 w-full rounded-full pr-12 pl-12 text-base text-text placeholder:text-text/80 focus-visible:outline-offset-[-1px]"
      />
      {query && (
        <button
          type="button"
          aria-label="Clear the search"
          onClick={() => {
            type("");
            box.current?.focus();
          }}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-full"
        >
          <Icon name="close" size={20} />
        </button>
      )}
    </form>
  );
}
