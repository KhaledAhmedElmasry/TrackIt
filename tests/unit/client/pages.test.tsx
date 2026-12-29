import { Suspense } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(main)/page";
import ListsPage from "@/app/(main)/lists/page";
import { TitleDetailClient } from "@/components/title/title-detail-client";
import { SaveProblem } from "@/components/tracking/save-problem";
import { cacheKey, clearCache, setCached } from "@/lib/client/cache";
import type { HomeSummary } from "@/lib/services/tracking.service";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: () => {}, push: () => {} }),
  useSearchParams: () => new URLSearchParams("tab=currently_watching"),
}));
vi.mock("@/components/auth/auth-context", () => ({
  useAuth: () => ({ user: { id: "viewer-1", email: "viewer@example.com" }, isLoading: false }),
}));

const ITEM = {
  tmdbId: 202,
  mediaType: "tv",
  status: "currently_watching",
  notify: false,
  rating: null,
  override: null,
  minimalSnapshot: { title: "Northern Lights", posterPath: null, yearRange: "2015" },
  // 13 to 15 were invented by the old Home
  watchedEpisodes: [{ season: 1, ranges: [[1, 10], [13, 15]] }],
};
const DETAILS = {
  id: 202,
  mediaType: "tv",
  title: "Northern Lights",
  overview: "",
  posterPath: null,
  yearRange: "2015",
  status: "Ended",
  genres: [],
  totalSeasons: 1,
  totalEpisodes: 12,
  seasonsSummary: [{ seasonNumber: 1, name: "Season 1", episodeCount: 12, airDate: null }],
};
const SEASON = {
  seasonNumber: 1,
  name: "Season 1",
  totalEpisodes: 12,
  airedEpisodesCount: 12,
  episodes: Array.from({ length: 12 }, (_, i) => ({
    seasonNumber: 1,
    episodeNumber: i + 1,
    name: `Part ${i + 1}`,
    airDate: "2015-01-01",
    isAired: true,
  })),
};
const HOME: HomeSummary = {
  nowShowing: [
    {
      id: "a",
      tmdbId: 202,
      title: "Northern Lights",
      posterPath: null,
      episodes: [11, 12].map((episode) => ({ season: 1, episode, name: `Part ${episode}`, isAired: true })),
      watchedCount: 10,
      totalEpisodes: 12,
    },
    { id: "b", tmdbId: 303, title: "Copper Tide", posterPath: null, episodes: [], watchedCount: 2, totalEpisodes: null },
  ],
  upcoming: [],
  counts: { want_to_watch: 0, currently_watching: 2, watched: 0 },
};

/** Saving never ends by itself, so whatever a test sees was there before the server answered. */
let saves: Array<{ url: string; body: unknown; answer: (status: number, body?: object) => void }>;
let tracked: object | null;

beforeEach(() => {
  clearCache();
  saves = [];
  tracked = ITEM;
  const reads: Record<string, () => object> = {
    "/api/tmdb/title?id=202&type=tv": () => ({ details: DETAILS, tracked }),
    "/api/tmdb/season?tvId=202&season=1": () => SEASON,
    "/api/tracking/home?v=2": () => HOME,
    "/api/tracking": () => ({ items: tracked ? [tracked] : [] }),
  };
  vi.stubGlobal("alert", vi.fn());
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init: RequestInit = {}) =>
      init.method
        ? new Promise((resolve) =>
            saves.push({
              url,
              body: init.body && JSON.parse(String(init.body)),
              answer: (status, body = {}) => resolve(Response.json(body, { status })),
            })
          )
        : Promise.resolve(Response.json({ success: true, data: reads[url]() }))
    )
  );
});
afterEach(async () => {
  cleanup();
  clearCache();
  // Signed out, so whatever is on its way ends with its answer
  await act(async () => saves.forEach(({ answer }) => answer(200)));
  vi.unstubAllGlobals();
});

const openTitle = async () => {
  const params = Promise.resolve({ type: "tv", id: "202" });
  await act(async () => {
    render(
      <Suspense>
        <SaveProblem />
        <TitleDetailClient params={params} />
      </Suspense>
    );
  });
  await screen.findByRole("button", { name: /^Episode 12,/ });
};
const episode = (number: number) => screen.getByRole("button", { name: new RegExp(`^Episode ${number},`) });

describe("The page of a series", () => {
  it("shows a mark before the server answers, and takes it back with a second press", async () => {
    await openTitle();
    fireEvent.click(episode(11));
    expect(episode(11)).toHaveAttribute("aria-pressed", "true");
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({ url: "/api/tracking/episode", body: { watched: true } });

    fireEvent.click(episode(11));
    expect(episode(11)).toHaveAttribute("aria-pressed", "false");
  });

  it("does not count episodes that do not exist", async () => {
    await openTitle();
    expect(screen.getByText("10 of 12 episodes watched")).toBeInTheDocument();
    fireEvent.click(episode(11));
    fireEvent.click(episode(12));
    expect(screen.queryByText(/UP NEXT/)).toBeNull();
    expect(screen.getByText("12 of 12 episodes watched")).toBeInTheDocument();
    expect(screen.getByText("Nothing left to watch")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Watched" })).toBeInTheDocument();
  });

  it("puts the mark back and says so when it can not be saved", async () => {
    await openTitle();
    fireEvent.click(episode(11));
    await act(async () => saves[0].answer(400, { success: false, error: { message: "This episode does not exist." } }));
    await waitFor(() => expect(episode(11)).toHaveAttribute("aria-pressed", "false"));
    expect(screen.getByRole("alert")).toHaveTextContent(/Northern Lights.*does not exist/);

    fireEvent.click(screen.getByRole("button", { name: "Close this message" }));
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(alert).not.toHaveBeenCalled();
  });

  it("adds a new series with its first mark", async () => {
    tracked = null;
    await openTitle();
    fireEvent.click(episode(1));
    expect(episode(1)).toHaveAttribute("aria-pressed", "true");
    expect(saves[0]).toMatchObject({ url: "/api/tracking", body: { title: "Northern Lights" } });
    await act(async () => saves[0].answer(200, { success: true, data: { tracked: { ...ITEM, watchedEpisodes: [] } } }));
    await waitFor(() => expect(saves[1]).toMatchObject({ url: "/api/tracking/episode" }));
    expect(episode(1)).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the other settings at once too", async () => {
    await openTitle();
    fireEvent.click(screen.getByRole("switch", { name: "New episode alerts" }));
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "On hold" }));
    expect(screen.getByRole("button", { name: "On hold" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Mark season watched" }));
    expect(screen.getByText("12 of 12 episodes watched")).toBeInTheDocument();
  });

  it("is not finished because of marks for episodes that do not exist", async () => {
    await openTitle();
    fireEvent.click(episode(11));
    expect(screen.getByRole("button", { name: "Watching" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(episode(12));
    expect(screen.getByRole("button", { name: "Watched" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Home", () => {
  it("opens for someone whose browser still has the copy from before", async () => {
    const series = { ...HOME.nowShowing[0], episodes: undefined, season: 1, episode: 13, episodeAired: true };
    const old = { ...HOME, nowShowing: [series] };
    setCached(cacheKey("viewer-1", "/api/tracking/home"), old);

    render(<HomePage />);
    expect(await screen.findByText("NEXT · S01 E11")).toBeInTheDocument();
  });

  const card = (title: string) => within(screen.getAllByRole("link", { name: title })[0].closest("article")!);

  it("moves to the next episode at once, and a double press marks only one", async () => {
    render(<HomePage />);
    await screen.findByText(/S01 E11/);
    const button = card("Northern Lights").getByRole("button", { name: "Mark watched" });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(card("Northern Lights").getByText(/S01 E12/)).toBeInTheDocument();
    expect(card("Northern Lights").getByText("11 OF 12 EPISODES")).toBeInTheDocument();
    expect(saves).toHaveLength(1);
    expect(saves[0].body).toEqual({ tmdbId: 202, watched: true, episodes: [{ seasonNumber: 1, episodeNumber: 11 }] });
  });

  it("offers no mark for an episode it does not know", async () => {
    render(<HomePage />);
    await screen.findByRole("link", { name: "See the episodes" });
    expect(card("Copper Tide").queryByRole("button")).toBeNull();
    expect(card("Copper Tide").getByRole("link", { name: "See the episodes" })).toHaveAttribute("href", "/title/tv/303");
  });
});

it("My Lists shows a press from another page", async () => {
  await openTitle();
  fireEvent.click(screen.getByRole("button", { name: "Dropped" }));
  cleanup();
  render(<ListsPage />);
  expect(await screen.findByText("DROPPED")).toBeInTheDocument();
});
