import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(main)/page";
import { useShownPicture } from "@/lib/client/big-picture";
import { cacheKey, clearCache, loadCached, setCached } from "@/lib/client/cache";
import { HOME_URL } from "@/lib/client/outbox";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { type Call, pretendServer } from "./viewer";

const account = vi.hoisted(() => ({ user: null as object | null, isLoading: false }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));

type Series = HomeSummary["nowShowing"][number];
const episode = (number: number, more: Partial<Series["episodes"][number]> = {}) => ({
  season: 2,
  episode: number,
  name: `Part ${number}`,
  airDate: "2015-01-01",
  stillPath: `/still${number}.jpg`,
  isAired: true,
  ...more,
});
const LIGHTS: Series = {
  id: "a",
  tmdbId: 202,
  title: "Northern Lights",
  posterPath: "/poster.jpg",
  backdropPath: "/wide.jpg",
  episodes: [episode(4, { name: "What the Radio Said" }), episode(5)],
  watchedCount: 11,
  totalEpisodes: 13,
};
const MOONS: Series = {
  ...LIGHTS,
  id: "b",
  tmdbId: 303,
  title: "Paper Moons",
  episodes: [episode(7, { stillPath: null })],
  watchedCount: 6,
  totalEpisodes: 10,
};
const COUNTS = { want_to_watch: 12, currently_watching: 2, watched: 38 };

let home: HomeSummary;
let saves: Call[];

beforeEach(() => {
  clearCache();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 29, 12) });
  account.user = { id: "viewer-1", email: "viewer@example.com" };
  account.isLoading = false;
  home = { nowShowing: [LIGHTS, MOONS], upcoming: [], counts: COUNTS };
  saves = pretendServer({ [HOME_URL]: () => home });
});
afterEach(async () => {
  cleanup();
  clearCache();
  await act(async () => saves.forEach(({ answer }) => answer(200)));
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const open = async () => {
  await act(async () => {
    render(<HomePage />);
  });
};
/** The large cards in a row. The first one stands in the middle. */
const largeCards = () => within(screen.getByRole("region", { name: "Next to watch" })).getAllByRole("listitem");
const firstCard = () => within(largeCards()[0]);
const card = (title: string) =>
  within(
    within(screen.getByRole("region", { name: "Watching" }))
      .getByRole("link", { name: new RegExp(`^${title}`) })
      .closest("li")!
  );
const pictures = (place: Pick<typeof screen, "queryAllByRole">) =>
  place.queryAllByRole("presentation").map((picture) => decodeURIComponent(picture.getAttribute("src")!));

describe("Home", () => {
  it("opens with the next episode, its picture, and what to press", async () => {
    await open();
    const next = firstCard();
    expect(next.getByRole("heading", { name: "Northern Lights" })).toBeInTheDocument();
    expect(next.getByText("Next is season 2, episode 4: What the Radio Said")).toBeInTheDocument();
    expect(pictures(next)[0]).toContain("/wide.jpg");
    // It also lies behind the whole page, very soft
    expect(renderHook(useShownPicture).result.current).toBe("/wide.jpg");
    expect(next.getByRole("link", { name: "Episodes" })).toHaveAttribute("href", "/title/tv/202");
  });

  it("does not say the number of an episode twice when it has no name", async () => {
    home.nowShowing = [{ ...LIGHTS, episodes: [episode(4, { name: "Episode 4" })] }];
    await open();
    expect(firstCard().getByText("Next is season 2, episode 4")).toBeInTheDocument();
  });

  it("moves to the next episode at once, and a double press marks only one", async () => {
    await open();
    const mark = firstCard().getByRole("button", { name: "Mark as watched" });
    fireEvent.click(mark);
    fireEvent.click(mark);

    expect(firstCard().getByText(/episode 5: Part 5$/)).toBeInTheDocument();
    expect(card("Northern Lights").getByText("12 of 13 watched")).toBeInTheDocument();
    expect(saves).toHaveLength(1);
    expect(saves[0].body).toEqual({ tmdbId: 202, watched: true, episodes: [{ seasonNumber: 2, episodeNumber: 4 }] });
  });

  it("a double press on the last episode does not mark the next series", async () => {
    home.nowShowing = [LIGHTS, MOONS].map((series) => ({
      ...series,
      episodes: series.episodes.slice(0, 1),
      watchedCount: 9,
      totalEpisodes: 10,
    }));
    await open();
    fireEvent.click(firstCard().getByRole("button", { name: "Mark as watched" }));
    fireEvent.click(firstCard().getByRole("button", { name: "Mark as watched" }));
    expect(firstCard().getByRole("heading", { name: "Paper Moons" })).toBeInTheDocument();
    expect(saves).toHaveLength(1);
  });

  it("shows every series with its poster and how much of it is watched", async () => {
    await open();
    expect(card("Northern Lights").getByText("11 of 13 watched")).toBeInTheDocument();
    expect(pictures(card("Northern Lights"))[0]).toContain("/poster.jpg");
    expect(card("Paper Moons").getByText("6 of 10 watched")).toBeInTheDocument();

    fireEvent.click(card("Paper Moons").getByRole("button", { name: "Mark Paper Moons S2 E7 as watched" }));
    expect(saves[0].body).toMatchObject({ tmdbId: 303, episodes: [{ seasonNumber: 2, episodeNumber: 7 }] });
  });

  it("says when an episode airs, and can not mark it before", async () => {
    home.nowShowing = [{ ...LIGHTS, episodes: [episode(6, { isAired: false, airDate: "2027-01-02" })] }, MOONS];
    await open();
    // One that can be watched now goes first
    expect(firstCard().getByRole("heading", { name: "Paper Moons" })).toBeInTheDocument();
    expect(card("Northern Lights").getByText("S2 E6 airs Jan 2")).toBeInTheDocument();
    expect(card("Northern Lights").queryByRole("button")).toBeNull();
  });

  it("says it in the first card too when nothing else is left", async () => {
    home.nowShowing = [{ ...LIGHTS, episodes: [episode(6, { isAired: false, airDate: "2027-01-02", name: "Homeward" })] }];
    await open();
    expect(firstCard().getByText("Season 2, episode 6 airs on Jan 2: Homeward")).toBeInTheDocument();
    expect(firstCard().queryByRole("button")).toBeNull();
  });

  it("only opens a series when nobody knows its episodes", async () => {
    home.nowShowing = [{ ...LIGHTS, episodes: [], totalEpisodes: null }];
    await open();
    expect(firstCard().queryByRole("button")).toBeNull();
    expect(firstCard().getByRole("link", { name: "Episodes" })).toHaveAttribute("href", "/title/tv/202");
    expect(card("Northern Lights").getByText("11 watched")).toBeInTheDocument();
    expect(card("Northern Lights").queryByRole("button")).toBeNull();
  });

  it("shows the next four that come soon, and leads to all of them", async () => {
    home.upcoming = [2, 3, 4, 5, 6].map((day) => ({
      tmdbId: 200 + day,
      title: "Northern Lights",
      season: 2,
      episode: 6,
      airDate: `2027-01-0${day}`,
      backdropPath: null,
    }));
    await open();
    const soon = within(screen.getByRole("region", { name: "Coming soon" })).getAllByRole("link");
    expect(soon.map((link) => link.getAttribute("href"))).toEqual([
      "/coming-soon",
      "/title/tv/202",
      "/title/tv/203",
      "/title/tv/204",
      "/title/tv/205",
    ]);
    expect(soon[1]).toHaveTextContent("SaturdayNorthern LightsSeason 2, episode 6");
  });

  describe("the large cards", () => {
    /** jsdom has no widths, so each card is 100 wide here. */
    const slideTo = (place: number) => {
      const row = largeCards()[0].parentElement!;
      largeCards().forEach((one, at) => Object.defineProperty(one, "offsetLeft", { value: at * 100, configurable: true }));
      row.scrollLeft = place * 100;
      fireEvent.scroll(row);
    };

    it("have every series that can be watched now, and only the one in the middle can be used", async () => {
      home.nowShowing = [LIGHTS, { ...MOONS, episodes: [episode(8, { isAired: false })] }, { ...MOONS, id: "c", tmdbId: 304, title: "Low Tide" }];
      await open();
      expect(largeCards().map((one) => one.querySelector("h2")!.textContent)).toEqual(["Northern Lights", "Low Tide"]);
      expect(largeCards().map((one) => one.querySelector("[inert]") !== null)).toEqual([false, true]);
      expect(screen.getByRole("button", { name: "Show Low Tide" })).toBeInTheDocument();
    });

    it("follow the row when it slides, with the picture behind the page", async () => {
      home.nowShowing = [LIGHTS, { ...MOONS, backdropPath: "/moons.jpg" }];
      await open();
      slideTo(1);
      expect(screen.getByRole("button", { name: "Show Northern Lights" })).toBeInTheDocument();
      expect(renderHook(useShownPicture).result.current).toBe("/moons.jpg");
      fireEvent.click(within(largeCards()[1]).getByRole("button", { name: "Mark as watched" }));
      expect(saves[0].body).toMatchObject({ tmdbId: 303 });
    });

    it("are not pulled back while a press slides them", async () => {
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      await open();
      const row = largeCards()[0].parentElement!;
      const scrollTo = vi.fn();
      row.scrollTo = scrollTo;
      vi.useFakeTimers();
      try {
        largeCards().forEach((one, at) => Object.defineProperty(one, "offsetLeft", { value: at * 100, configurable: true }));
        fireEvent.click(screen.getByRole("button", { name: "Show Paper Moons" }));
        expect(scrollTo).toHaveBeenCalledWith({ left: 100, behavior: "smooth" });
        // The browser snaps to the card it was on whenever something on the page changes
        expect(row.style.scrollSnapType).toBe("none");
        slideTo(0.6);
        act(() => void vi.advanceTimersByTime(100));
        expect(row.style.scrollSnapType).toBe("none");
        slideTo(1);
        act(() => void vi.advanceTimersByTime(1000));
        expect(row.style.scrollSnapType).toBe("");
      } finally {
        vi.useRealTimers();
      }
    });

    it("stay in their order when a press moves a series to the front of the lists", async () => {
      await open();
      home.nowShowing = [{ ...MOONS, watchedCount: 7 }, LIGHTS];
      await act(async () => void (await loadCached("viewer-1", HOME_URL)));
      expect(card("Paper Moons").getByText("7 of 10 watched")).toBeInTheDocument();
      expect(largeCards().map((one) => one.querySelector("h2")!.textContent)).toEqual(["Northern Lights", "Paper Moons"]);
    });
  });

  it("offers the list to start from when nothing is being watched", async () => {
    home.nowShowing = [];
    await open();
    expect(screen.queryByRole("region", { name: "Next to watch" })).toBeNull();
    expect(screen.getByRole("link", { name: "Pick from Want to watch" })).toHaveAttribute(
      "href",
      "/lists?tab=want_to_watch"
    );
  });

  it("starts a new account with the search", async () => {
    home = { nowShowing: [], upcoming: [], counts: { want_to_watch: 0, currently_watching: 0, watched: 0 } };
    await open();
    expect(screen.getByText("Your lists are empty")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find a title" })).toHaveAttribute("href", "/search");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("welcomes someone who is not signed in", async () => {
    account.user = null;
    await open();
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("says when it can not be loaded, and tries again", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no internet")));
    await open();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the server");

    saves = pretendServer({ [HOME_URL]: () => home });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(firstCard().getByRole("heading", { name: "Northern Lights" })).toBeInTheDocument();
  });

  it("opens for someone whose browser still has a copy from before", async () => {
    for (const url of ["/api/tracking/home", "/api/tracking/home?v=2"]) {
      setCached(cacheKey("viewer-1", url), { ...home, nowShowing: [{ ...LIGHTS, episodes: undefined }] });
    }
    await open();
    expect(firstCard().getByText(/What the Radio Said/)).toBeInTheDocument();
  });
});
