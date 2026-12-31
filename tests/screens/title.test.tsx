import { Suspense } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TitlePage } from "@/components/title/title-page";
import { SaveProblem } from "@/components/tracking/save-problem";
import { clearCache } from "@/lib/client/cache";
import { addDialogsToJsdom } from "./jsdom-dialog";

const account = vi.hoisted(() => ({ user: null as object | null, isLoading: false }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ back: () => {}, push: () => {} }) }));

const DAY = 24 * 60 * 60 * 1000;
const isoDay = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

const part = (season: number, number: number, more: object = {}) => ({
  seasonNumber: season,
  episodeNumber: number,
  name: `Part ${season}.${number}`,
  overview: `What happens in ${season}.${number}.`,
  airDate: "2015-01-01",
  runtime: 40 + number,
  stillPath: null,
  isAired: true,
  isSpecial: season === 0,
  ...more,
});
const seasonOf = (seasonNumber: number, episodes: Array<{ isAired: boolean }>) => ({
  seasonNumber,
  name: `Season ${seasonNumber}`,
  episodes,
  totalEpisodes: episodes.length,
  airedEpisodesCount: seasonNumber > 0 ? episodes.filter(({ isAired }) => isAired).length : 0,
});
const numbers = (length: number, first = 1) => Array.from({ length }, (_, index) => first + index);

const DETAILS = {
  id: 202,
  mediaType: "tv",
  title: "Northern Lights",
  overview: "A lighthouse keeper counts the lights.",
  posterPath: "/aurora.jpg",
  yearRange: "2015 - ",
  status: "Returning Series",
  isFinished: false,
  ageRating: "TV-14",
  averageRuntimeMinutes: 45,
  genres: ["Drama", "Mystery"],
  totalSeasons: 2,
  totalEpisodes: 18,
  seasonsSummary: [
    { seasonNumber: 0, name: "Specials", episodeCount: 1, airDate: null },
    { seasonNumber: 1, name: "Season 1", episodeCount: 12, airDate: null },
    { seasonNumber: 2, name: "Season 2", episodeCount: 6, airDate: null },
  ],
  nextEpisodeToAir: { airDate: isoDay(5), seasonNumber: 2, episodeNumber: 6, name: "Part 2.6" },
};
const SERIES = {
  tmdbId: 202,
  mediaType: "tv",
  status: "currently_watching",
  notify: false,
  rating: null,
  override: null,
  minimalSnapshot: { title: "Northern Lights", posterPath: null, yearRange: "2015 - " },
  // 13 to 15 were invented by the old Home
  watchedEpisodes: [
    { season: 1, ranges: [[1, 15]] },
    { season: 2, ranges: [[1, 2]] },
  ],
};
const MOVIE_DETAILS = {
  id: 101,
  mediaType: "movie",
  title: "Copper Tide",
  overview: "",
  posterPath: null,
  yearRange: "1990",
  status: "Released",
  genres: ["Adventure"],
  averageRuntimeMinutes: 112,
  ageRating: null,
  belongsToCollection: { id: 900, name: "Copper Tide Collection", posterPath: null },
};
const MOVIE = {
  tmdbId: 101,
  mediaType: "movie",
  status: "want_to_watch",
  notify: false,
  rating: 8.5,
  override: null,
  minimalSnapshot: { title: "Copper Tide", posterPath: null, yearRange: "1990" },
  watchedEpisodes: [],
};

let answers: Record<string, () => { status?: number; body: object }>;
/** Saving never ends by itself, so whatever a test sees was there before the server answered. */
let saves: Array<{ call: string; body: Record<string, unknown>; answer: (status: number, body?: object) => void }>;
const data = (value: unknown) => () => ({ body: { success: true, data: value } });

beforeAll(addDialogsToJsdom);
beforeEach(() => {
  account.user = { id: "viewer-1", hasTmdbKey: true };
  saves = [];
  answers = {
    "/api/tmdb/title?id=202&type=tv": data({ details: DETAILS, tracked: SERIES }),
    "/api/tmdb/season?tvId=202&season=0": data(seasonOf(0, [part(0, 1)])),
    "/api/tmdb/season?tvId=202&season=1": data(seasonOf(1, numbers(12).map((n) => part(1, n)))),
    "/api/tmdb/season?tvId=202&season=2": data(
      seasonOf(2, [
        ...numbers(5).map((n) => part(2, n)),
        part(2, 6, { airDate: "2099-01-02", isAired: false, runtime: null }),
      ])
    ),
    "/api/tmdb/title?id=101&type=movie": data({ details: MOVIE_DETAILS, tracked: MOVIE }),
    "/api/tmdb/collection?id=900": data({
      id: 900,
      name: "Copper Tide Collection",
      parts: [
        { id: 101, title: "Copper Tide", posterPath: null, yearRange: "1990" },
        { id: 102, title: "Copper Tide Returns", posterPath: null, yearRange: "1994" },
        { id: 103, title: "Copper Tide Forever", posterPath: null, yearRange: "1998" },
      ],
    }),
    "/api/tracking": data({ items: [MOVIE, { ...MOVIE, tmdbId: 103, status: "watched" }] }),
  };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, { method, body }: RequestInit = {}) => {
      if (!method) {
        const answer = answers[url]();
        return Promise.resolve(Response.json(answer.body, { status: answer.status ?? 200 }));
      }
      return new Promise((resolve) =>
        saves.push({
          call: `${method} ${url}`,
          body: body ? JSON.parse(String(body)) : {},
          answer: (status, reply = {}) => resolve(Response.json(reply, { status })),
        })
      );
    })
  );
});
afterEach(async () => {
  cleanup();
  clearCache();
  // Signed out, so whatever is on its way ends with its answer
  await act(async () => saves.forEach(({ answer }) => answer(200)));
  vi.unstubAllGlobals();
});

const open = async (type: string, id: string) => {
  const params = Promise.resolve({ type, id });
  await act(async () => {
    render(
      <Suspense>
        <SaveProblem />
        <TitlePage params={params} />
      </Suspense>
    );
  });
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const row = async (name: string) => within((await screen.findByText(name)).closest("li")!);
const mark = async (number: number) => await screen.findByRole("button", { name: new RegExp(`^Episode ${number},`) });
const seasons = () => screen.getByRole("combobox", { name: "Season" });
const chooseSeason = (season: string) => {
  fireEvent.click(seasons());
  fireEvent.click(screen.getByRole("option", { name: season === "0" ? "Specials" : `Season ${season}` }));
};

describe("The page of a series", () => {
  const openSeries = async () => {
    await open("tv", "202");
    await mark(1);
  };

  it("says what the series is", async () => {
    await openSeries();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Northern Lights");
    expect(
      screen.getByText("Since 2015, 2 seasons, 18 episodes, 45 min each, rated TV-14, drama and mystery")
    ).toBeInTheDocument();
    expect(screen.getByText("A lighthouse keeper counts the lights.")).toBeInTheDocument();
  });

  it("opens on the season of the next episode, and leaves out marks that do not exist", async () => {
    await openSeries();
    expect(seasons()).toHaveTextContent("Season 2");
    expect(screen.getByText("14 of 18 watched")).toBeInTheDocument();
    expect(screen.getByText("2 of 5 aired watched, 1 still to come")).toBeInTheDocument();
    expect(button("Mark S2 E3 as watched")).toBeInTheDocument();
    expect((await row("Part 2.3")).getByText("43 min").closest("li")).toHaveAttribute("aria-current", "true");
  });

  it("shows a mark before the server answers, and takes it back with a second press", async () => {
    await openSeries();
    fireEvent.click(await mark(3));
    expect(await mark(3)).toHaveAttribute("aria-pressed", "true");
    expect(button("Mark S2 E4 as watched")).toBeInTheDocument();
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({
      call: "PUT /api/tracking/episode",
      body: { tmdbId: 202, watched: true, episodes: [{ seasonNumber: 2, episodeNumber: 3 }] },
    });

    fireEvent.click(await mark(3));
    expect(await mark(3)).toHaveAttribute("aria-pressed", "false");
  });

  it("marks the next episode with the large button, and a double press marks only one", async () => {
    await openSeries();
    const large = button("Mark S2 E3 as watched");
    fireEvent.click(large);
    fireEvent.click(large);
    expect(button("Mark S2 E4 as watched")).toBeInTheDocument();
    expect(saves).toHaveLength(1);
  });

  it("puts the mark back and says so when it can not be saved", async () => {
    await openSeries();
    fireEvent.click(await mark(3));
    await act(async () => saves[0].answer(400, { success: false, error: { message: "This episode does not exist." } }));
    await waitFor(async () => expect(await mark(3)).toHaveAttribute("aria-pressed", "false"));
    expect(screen.getByRole("alert")).toHaveTextContent(/Northern Lights.*does not exist/);
  });

  it("marks everything up to an episode", async () => {
    await openSeries();
    expect((await row("Part 2.3")).queryByRole("button", { name: /up to here/ })).toBeNull();
    fireEvent.click((await row("Part 2.5")).getByRole("button", { name: "Watched up to here" }));
    expect(await mark(4)).toHaveAttribute("aria-pressed", "true");
    expect(saves[0]).toMatchObject({
      call: "POST /api/tracking/all-up-to-here",
      body: { targetSeason: 2, targetEpisode: 5 },
    });
    expect(screen.getByText(/^You are up to date\. The next episode airs/)).toBeInTheDocument();
  });

  it("offers the ones before too, in the row of a later episode that was just marked", async () => {
    await openSeries();
    fireEvent.click(await mark(5));
    expect(await mark(4)).toHaveAttribute("aria-pressed", "false");
    fireEvent.click((await row("Part 2.5")).getByRole("button", { name: "Watched up to here" }));
    expect(await mark(4)).toHaveAttribute("aria-pressed", "true");
    expect(await mark(5)).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Watched up to here" })).toBeNull();
  });

  it("marks the whole season that aired, without asking", async () => {
    await openSeries();
    fireEvent.click(button("Mark season as watched"));
    expect(screen.getByText("5 of 5 aired watched, 1 still to come")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark season as watched" })).toBeNull();
    expect(saves[0].body).toMatchObject({ seasonNumber: 2, maxAiredEpisode: 5 });
  });

  it("an episode that has not aired has its day and no mark", async () => {
    await openSeries();
    const last = await row("Part 2.6");
    expect(last.getByText("Airs Jan 2, 2099")).toBeInTheDocument();
    expect(last.queryByRole("button")).toBeNull();
  });

  it("opens another season, and the specials, which do not count", async () => {
    await openSeries();
    chooseSeason("1");
    expect(await screen.findByText("Part 1.12")).toBeInTheDocument();
    expect(screen.getByText("12 of 12 watched")).toBeInTheDocument();

    chooseSeason("0");
    expect(await screen.findByText("Part 0.1")).toBeInTheDocument();
    expect(screen.getByText("Specials do not count toward the series.")).toBeInTheDocument();
    fireEvent.click(await mark(1));
    expect(await mark(1)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("14 of 18 watched")).toBeInTheDocument();
  });

  it("says when a season can not be opened, and tries again", async () => {
    await openSeries();
    const season = answers["/api/tmdb/season?tvId=202&season=1"];
    answers["/api/tmdb/season?tvId=202&season=1"] = () => ({
      status: 502,
      body: { success: false, error: { message: "TMDB is not there." } },
    });
    chooseSeason("1");
    expect(await screen.findByText("TMDB is not there.")).toBeInTheDocument();
    answers["/api/tmdb/season?tvId=202&season=1"] = season;
    fireEvent.click(button("Try again"));
    expect(await screen.findByText("Part 1.1")).toBeInTheDocument();
  });

  it("changes the status and the notifications at once", async () => {
    await openSeries();
    fireEvent.click(screen.getByRole("switch", { name: "Notify me of new episodes" }));
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
    expect(button("Watching")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("On hold"));
    expect(button("On hold")).toHaveAttribute("aria-pressed", "true");
    expect(button("Watching")).toHaveAttribute("aria-pressed", "false");
  });

  it("asks before it removes the series", async () => {
    await openSeries();
    fireEvent.click(button("Remove from my lists"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(saves).toHaveLength(0);

    fireEvent.click(button("Remove from my lists"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button("Add to Want to watch")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(saves[0].call).toBe("DELETE /api/tracking?tmdbId=202&mediaType=tv");
  });

  it("adds a new series with its first mark", async () => {
    answers["/api/tmdb/title?id=202&type=tv"] = data({ details: DETAILS, tracked: null });
    await openSeries();
    fireEvent.click(await mark(1));
    expect(await mark(1)).toHaveAttribute("aria-pressed", "true");
    expect(saves[0]).toMatchObject({ call: "POST /api/tracking", body: { title: "Northern Lights", notify: true } });
  });

  it("says so when everything is watched", async () => {
    const ended = { ...DETAILS, nextEpisodeToAir: null, status: "Ended", totalEpisodes: 12, yearRange: "2015 - 2016" };
    const seasonsSummary = DETAILS.seasonsSummary.slice(0, 2);
    answers["/api/tmdb/title?id=202&type=tv"] = data({ details: { ...ended, seasonsSummary }, tracked: SERIES });
    await openSeries();
    // The series and its only season
    expect(screen.getAllByText("12 of 12 watched")).toHaveLength(2);
    expect(screen.getByText("You have watched every episode.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Mark S/ })).toBeNull();
  });

  it("goes on to the next season after the last episode of one", async () => {
    const tracked = { ...SERIES, watchedEpisodes: [{ season: 1, ranges: [[1, 11]] }] };
    answers["/api/tmdb/title?id=202&type=tv"] = data({ details: DETAILS, tracked });
    await open("tv", "202");
    fireEvent.click(await screen.findByRole("button", { name: "Mark S1 E12 as watched" }));
    expect(await screen.findByRole("button", { name: "Mark S2 E1 as watched" })).toBeInTheDocument();
    // The viewer chose no other season, so the list stays where it is
    expect(seasons()).toHaveTextContent("Season 1");
  });

  it("says when a season has no episodes yet", async () => {
    answers["/api/tmdb/season?tvId=202&season=2"] = data(seasonOf(2, []));
    await open("tv", "202");
    await screen.findByRole("combobox", { name: "Season" });
    chooseSeason("2");
    expect(await screen.findByText("TMDB has no episodes of this season yet.")).toBeInTheDocument();
    expect(screen.queryByText("0 of 0 watched")).toBeNull();
  });

  it("does not call a series without episodes watched", async () => {
    const empty = { ...DETAILS, seasonsSummary: [], totalSeasons: 0, totalEpisodes: 0, nextEpisodeToAir: null };
    answers["/api/tmdb/title?id=202&type=tv"] = data({ details: empty, tracked: { ...SERIES, watchedEpisodes: [] } });
    await open("tv", "202");
    expect(await screen.findByText("TMDB has no episodes of this series yet.")).toBeInTheDocument();
    expect(screen.queryByText("You have watched every episode.")).toBeNull();
    expect(screen.queryByText("0 of 0 watched")).toBeNull();
  });

  it("goes on when a season lists fewer episodes than TMDB counts", async () => {
    const seasonsSummary = DETAILS.seasonsSummary.map((s) => (s.seasonNumber === 1 ? { ...s, episodeCount: 13 } : s));
    const tracked = { ...SERIES, watchedEpisodes: [{ season: 1, ranges: [[1, 12]] }, { season: 2, ranges: [[1, 2]] }] };
    answers["/api/tmdb/title?id=202&type=tv"] = data({ details: { ...DETAILS, seasonsSummary }, tracked });
    await open("tv", "202");
    expect(await screen.findByRole("button", { name: "Mark S2 E3 as watched" })).toBeInTheDocument();
  });
});

describe("Marks for episodes that do not exist", () => {
  it("do not finish a series", async () => {
    const tracked = { ...SERIES, watchedEpisodes: [{ season: 1, ranges: [[1, 10], [13, 15]] }] };
    const seasonsSummary = [{ seasonNumber: 1, name: "Season 1", episodeCount: 12, airDate: null }];
    const details = { ...DETAILS, totalEpisodes: 12, seasonsSummary, nextEpisodeToAir: null };
    answers["/api/tmdb/title?id=202&type=tv"] = data({ details, tracked });
    await open("tv", "202");
    fireEvent.click(await mark(11));
    expect(button("Watching")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(await mark(12));
    expect(button("Watched")).toHaveAttribute("aria-pressed", "true");
  });
});

describe("The rating", () => {
  const rate = (value: string) => {
    fireEvent.change(screen.getByLabelText("From 0 to 10"), { target: { value } });
    fireEvent.click(button("Save"));
  };

  it("takes up to two decimals, and shows at once", async () => {
    await open("tv", "202");
    fireEvent.click(await screen.findByRole("button", { name: "My rating Not rated yet" }));
    rate("8,25");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button("My rating 8.25 of 10")).toBeInTheDocument();
    expect(saves[0].body).toMatchObject({ rating: 8.25 });
  });

  it.each(["", "ten", "11", "-1", "7.125", "1e1"])("says what is wrong with %j", async (value) => {
    await open("tv", "202");
    fireEvent.click(await screen.findByRole("button", { name: "My rating Not rated yet" }));
    rate(value);
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent(/number from 0 to 10/);
    expect(saves).toHaveLength(0);
  });

  it("can be taken away", async () => {
    await open("movie", "101");
    fireEvent.click(await screen.findByRole("button", { name: "My rating 8.5 of 10" }));
    expect(screen.getByLabelText("From 0 to 10")).toHaveValue("8.5");
    fireEvent.click(button("Clear my rating"));
    expect(button("My rating Not rated yet")).toBeInTheDocument();
    expect(saves[0].body).toMatchObject({ rating: null });
  });
});

describe("The page of a movie", () => {
  const openMovie = async () => {
    await open("movie", "101");
    await screen.findByText("Copper Tide Returns");
    await waitFor(() => expect(collection("Copper Tide Returns").getByRole("button")).toBeEnabled());
  };
  const collection = (title: string) =>
    within(within(screen.getByRole("region", { name: "Copper Tide Collection" })).getByText(title).closest("li")!);

  it("is marked and taken back", async () => {
    await openMovie();
    expect(screen.getByText("1990, 1 h 52 min, adventure")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    fireEvent.click(button("Mark as watched"));
    expect(saves[0]).toMatchObject({ call: "PUT /api/tracking/movie", body: { tmdbId: 101, watched: true } });
    expect(button("Watched")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("Mark as not watched"));
    expect(button("Mark as watched")).toBeInTheDocument();
  });

  it("can be marked before it is on a list", async () => {
    answers["/api/tmdb/title?id=101&type=movie"] = data({ details: MOVIE_DETAILS, tracked: null });
    await openMovie();
    expect(button("Add to Want to watch")).toBeInTheDocument();
    fireEvent.click(button("Mark as watched"));
    expect(button("Mark as not watched")).toBeInTheDocument();
    expect(saves[0]).toMatchObject({ call: "POST /api/tracking", body: { title: "Copper Tide", notify: false } });
  });

  it("shows its collection, and marks one part of it", async () => {
    await openMovie();
    expect(screen.getByText("1 of 3 watched")).toBeInTheDocument();
    expect(collection("Copper Tide Returns").getByRole("link")).toHaveAttribute("href", "/title/movie/102");
    fireEvent.click(collection("Copper Tide Returns").getByRole("button", { name: "Copper Tide Returns" }));
    expect(screen.getByText("2 of 3 watched")).toBeInTheDocument();
    expect(saves[0]).toMatchObject({ call: "POST /api/tracking", body: { tmdbId: 102, yearRange: "1994" } });
    await act(async () => saves[0].answer(200, { success: true, data: {} }));
    await waitFor(() => expect(saves[1]).toMatchObject({ call: "PUT /api/tracking/movie", body: { tmdbId: 102 } }));
  });

  it("asks before it marks the whole collection, and leaves out what is watched", async () => {
    await openMovie();
    fireEvent.click(button("Mark all as watched"));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("This marks 2 more movies: Copper Tide and Copper Tide Returns.")).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Mark them" }));

    expect(screen.getByText("3 of 3 watched")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark all as watched" })).toBeNull();
    expect(saves.map(({ body }) => body.tmdbId)).toEqual([101, 102]);
    expect(button("Mark as not watched")).toBeInTheDocument();
  });

  it("a part that can not be saved goes back, with a message", async () => {
    await openMovie();
    fireEvent.click(collection("Copper Tide Forever").getByRole("button"));
    expect(screen.getByText("0 of 3 watched")).toBeInTheDocument();
    await act(async () => saves[0].answer(400, { success: false, error: { message: "That did not work." } }));
    await waitFor(() => expect(screen.getByText("1 of 3 watched")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent(/Copper Tide Forever.*That did not work/);
  });
});

describe("When there is nothing to show", () => {
  it("says why, and tries again", async () => {
    const title = answers["/api/tmdb/title?id=202&type=tv"];
    answers["/api/tmdb/title?id=202&type=tv"] = () => ({
      status: 502,
      body: { success: false, error: { message: "TMDB is not there." } },
    });
    await open("tv", "202");
    expect(await screen.findByText("TMDB is not there.")).toBeInTheDocument();
    expect(button("Back")).toBeInTheDocument();
    answers["/api/tmdb/title?id=202&type=tv"] = title;
    fireEvent.click(button("Try again"));
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Northern Lights");
  });

  it("leads to the settings without a key, and to the sign-in without an account", async () => {
    account.user = { id: "viewer-1", hasTmdbKey: false };
    await open("tv", "202");
    expect(screen.getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/profile");
    cleanup();

    account.user = null;
    await open("tv", "202");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["person", "202"],
    ["tv", "abc"],
  ])("knows that /title/%s/%s is nothing", async (type, id) => {
    await open(type, id);
    expect(screen.getByText("There is no such title")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});
