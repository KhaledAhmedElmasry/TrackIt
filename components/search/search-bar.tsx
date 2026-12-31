"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useSearch } from "./search-context";

const PAGE = "/search";
const LABEL = "Search movies and series";

const addressOf = (query: string) => (query.trim() ? `${PAGE}?q=${encodeURIComponent(query)}` : PAGE);
const readAddress = () => new URLSearchParams(window.location.search).get("q") ?? "";

/** Once in the frame: what is typed and the address of the results follow each other. */
export function SearchAddress() {
  const { query, setQuery, endOpening } = useSearch();
  const pathname = usePathname();

  const arrive = useEffectEvent(() => {
    const isFromTyping = endOpening();
    if (pathname !== PAGE) setQuery("");
    // More was typed while the page was opening
    else if (isFromTyping) window.history.replaceState(null, "", addressOf(query));
    else setQuery(readAddress());
  });
  useEffect(() => arrive(), [pathname]);
  return null;
}

/**
 * The box to type a search in: in the menu of a wide window, and at the top of the results
 * on a phone. Typing opens the results, and from then on the address follows what is typed
 * without adding steps back.
 */
export function SearchBar() {
  const { query, setQuery, startOpening } = useSearch();
  const isOpen = usePathname() === PAGE;
  const router = useRouter();
  const box = useRef<HTMLInputElement>(null);

  // One that the window is too narrow for does not take the keyboard
  useEffect(() => {
    if (isOpen && !readAddress()) box.current?.focus();
  }, [isOpen]);

  const type = (words: string) => {
    setQuery(words);
    if (isOpen) window.history.replaceState(null, "", addressOf(words));
    else if (words.trim() && startOpening()) router.push(addressOf(words));
  };

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isOpen && query.trim()) router.push(addressOf(query));
        // Puts the keyboard of a phone away, so the results can be seen
        box.current?.blur();
      }}
      className="relative min-w-0 max-md:flex-1"
    >
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center quiet">
        <Icon name="search" size={18} />
      </span>
      <input
        ref={box}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        aria-label={LABEL}
        placeholder="Search"
        value={query}
        onChange={(event) => type(event.target.value)}
        className="h-11 w-full pressed rounded-control pr-11 pl-[43px] text-base text-text placeholder:quiet focus-visible:outline-offset-[-1px]"
      />
      {query && (
        <button
          type="button"
          aria-label="Clear the search"
          onClick={() => {
            type("");
            box.current?.focus();
          }}
          className="presses absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-full"
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </form>
  );
}
