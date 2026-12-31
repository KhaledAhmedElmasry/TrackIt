import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SearchAddress, SearchBar } from "@/components/search/search-bar";
import { SearchProvider, useSearch } from "@/components/search/search-context";

const next = vi.hoisted(() => ({ path: "/", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => next.path,
  useRouter: () => ({ push: next.push }),
}));

function Page() {
  return <output>{useSearch().query}</output>;
}
const tree = () => (
  <SearchProvider>
    <SearchAddress />
    <SearchBar />
    <Page />
  </SearchProvider>
);
const box = () => screen.getByRole<HTMLInputElement>("searchbox", { name: "Search movies and series" });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const searched = () => screen.getByRole("status").textContent;

/** Renders the bar, and gives back a way to go to an address as the router does. */
function openAt(address: string) {
  const go = (to: string) => {
    window.history.pushState(null, "", to);
    next.path = window.location.pathname;
  };
  go(address);
  const { rerender } = render(tree());
  return (to: string) =>
    act(() => {
      go(to);
      rerender(tree());
    });
}

beforeEach(() => next.push.mockReset());

describe("The search bar", () => {
  it("keeps the words that were typed in one place when another place shows them too", () => {
    const two = () => (
      <SearchProvider>
        <SearchAddress />
        <SearchBar />
        <SearchBar />
      </SearchProvider>
    );
    window.history.pushState(null, "", "/lists");
    next.path = "/lists";
    const { rerender } = render(two());
    const boxes = () => screen.getAllByRole<HTMLInputElement>("searchbox");
    fireEvent.change(boxes()[1], { target: { value: "h" } });
    fireEvent.change(boxes()[1], { target: { value: "har" } });
    act(() => {
      window.history.pushState(null, "", "/search?q=h");
      next.path = "/search";
      rerender(two());
    });
    expect(boxes().map(({ value }) => value)).toEqual(["har", "har"]);
    expect(next.push).toHaveBeenCalledTimes(1);
  });

  it("opens the results with the first letter, once", () => {
    const go = openAt("/lists");
    type("h");
    type("ha");

    expect(next.push.mock.calls).toEqual([["/search?q=h"]]);

    // The page opens a moment later, and nothing that was typed meanwhile is lost
    go("/search?q=h");
    expect(box()).toHaveValue("ha");
    expect(window.location.search).toBe("?q=ha");
    expect(searched()).toBe("ha");
  });

  it("does not open the results for a space", () => {
    openAt("/");
    type(" ");
    expect(next.push).not.toHaveBeenCalled();
  });

  it("keeps the address in step on the results, without new steps back", () => {
    openAt("/search?q=harbor");
    expect(box()).toHaveValue("harbor");
    const steps = window.history.length;

    type("harbor & sea");

    expect(window.location.search).toBe("?q=harbor%20%26%20sea");
    expect(window.history.length).toBe(steps);
    expect(next.push).not.toHaveBeenCalled();
  });

  it("is empty on another page, and has the words again after going back", () => {
    const go = openAt("/search?q=harbor");
    go("/title/tv/101");
    expect(box()).toHaveValue("");

    go("/search?q=harbor");
    expect(box()).toHaveValue("harbor");
    expect(searched()).toBe("harbor");
  });

  it("the cross empties it and stays in it", () => {
    openAt("/search?q=harbor");
    fireEvent.click(screen.getByRole("button", { name: "Clear the search" }));

    expect(box()).toHaveValue("");
    expect(box()).toHaveFocus();
    expect(window.location.pathname + window.location.search).toBe("/search");
    expect(screen.queryByRole("button", { name: "Clear the search" })).toBeNull();
  });

  it("is ready to type in when the search opens empty", () => {
    const go = openAt("/title/tv/101");
    expect(box()).not.toHaveFocus();
    go("/search");
    expect(box()).toHaveFocus();
  });

  it("can be opened again after leaving while the results were opening", () => {
    const go = openAt("/");
    type("h");
    go("/lists");
    type("k");
    expect(next.push.mock.calls).toEqual([["/search?q=h"], ["/search?q=k"]]);
  });
});
