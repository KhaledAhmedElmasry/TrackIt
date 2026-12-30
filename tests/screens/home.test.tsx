import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(main)/page";
import { useShownPicture } from "@/lib/client/big-picture";
import { cacheKey, clearCache, setCached } from "@/lib/client/cache";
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
const firstCard = () => within(screen.getByRole("region", { name: "Next to watch" }));
const card = (title: string) =>
  within(
    within(screen.getByRole("region", { name: "Watching now" }))
      .getByRole("link", { name: title })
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
    // It lies behind the whole page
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
    expect(card("Northern Lights").getByText("S2 E5, 12 of 13 watched")).toBeInTheDocument();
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

  it("shows every series with the picture of its next episode, or of the series", async () => {
    await open();
    expect(card("Northern Lights").getByText("S2 E4, 11 of 13 watched")).toBeInTheDocument();
    expect(pictures(card("Northern Lights"))[0]).toContain("/still4.jpg");
    expect(card("Paper Moons").getByText("S2 E7, 6 of 10 watched")).toBeInTheDocument();
    expect(pictures(card("Paper Moons"))[0]).toContain("/wide.jpg");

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

  it("shows what comes soon and the lists with their sizes", async () => {
    home.upcoming = [{ tmdbId: 202, title: "Northern Lights", season: 2, episode: 6, airDate: "2027-01-02" }];
    await open();
    const soon = within(screen.getByRole("region", { name: "Coming soon" })).getByRole("link");
    expect(soon).toHaveAttribute("href", "/title/tv/202");
    expect(soon).toHaveTextContent("JAN02Northern LightsS2 E6Saturday");

    const lists = within(screen.getByRole("region", { name: "My lists" })).getAllByRole("link");
    expect(lists.map((link) => [link.getAttribute("href"), link.textContent])).toEqual([
      ["/lists?tab=currently_watching", "Watching2"],
      ["/lists?tab=want_to_watch", "Want to watch12"],
      ["/lists?tab=watched", "Watched38"],
    ]);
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
