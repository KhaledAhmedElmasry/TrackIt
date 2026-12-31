import { describe, expect, it } from "vitest";
import {
  applyChange,
  applyToHome,
  applyToLibrary,
  requestFor,
  type SeriesSize,
  type TitleChange,
  type TrackedTitle,
} from "@/lib/client/title-changes";
import type { HomeSummary } from "@/lib/services/tracking.service";

const info = { title: "Northern Lights", posterPath: "/aurora.jpg", yearRange: "2015 - 2019" };
const size: SeriesSize = {
  totalEpisodes: 14,
  seasons: [
    { seasonNumber: 0, episodeCount: 2 },
    { seasonNumber: 1, episodeCount: 12 },
    { seasonNumber: 2, episodeCount: 2 },
  ],
};
const tracked = (changes: Partial<TrackedTitle> = {}): TrackedTitle => ({
  tmdbId: 202,
  mediaType: "tv",
  status: "want_to_watch",
  override: null,
  rating: null,
  notify: false,
  minimalSnapshot: info,
  watchedEpisodes: [],
  ...changes,
});
const movie = (changes: Partial<TrackedTitle> = {}) => tracked({ mediaType: "movie", ...changes });
const after = (title: TrackedTitle | null, ...changes: TitleChange[]) =>
  changes.reduce((now, change) => applyChange(now, { tmdbId: 202, mediaType: "tv" }, change, size), title);
const episodes = (list: number[], watched = true, season = 1): TitleChange => ({
  type: "episodes",
  season,
  episodes: list,
  watched,
});

describe("What a press does to a title", () => {
  it("adds a title once", () => {
    const added = after(null, { type: "add", info, notify: true });
    expect(added).toMatchObject({ tmdbId: 202, status: "want_to_watch", notify: true, minimalSnapshot: info });

    const started = tracked({ rating: 8 });
    expect(after(started, { type: "add", info, notify: true })).toBe(started);
  });

  it("removes it, and marks nothing on a title that is not in the lists", () => {
    expect(after(tracked(), { type: "remove" })).toBeNull();
    expect(after(null, episodes([1]))).toBeNull();
  });

  it("marks episodes, starts the series and turns its notifications on", () => {
    expect(after(tracked(), episodes([1, 2]))).toMatchObject({
      watchedEpisodes: [{ season: 1, ranges: [[1, 2]] }],
      status: "currently_watching",
      notify: true,
    });
  });

  it("gives the same when it is applied twice, and never changes what it was given", () => {
    const before = tracked({ watchedEpisodes: [{ season: 1, ranges: [[1, 3]] }], status: "currently_watching" });
    const copy = structuredClone(before);
    const once = after(before, episodes([4]));
    expect(after(once, episodes([4]))).toEqual(once);
    expect(before).toEqual(copy);
  });

  it("takes a mark away again", () => {
    const back = after(tracked(), episodes([1]), episodes([1], false));
    expect(back).toMatchObject({ watchedEpisodes: [], status: "want_to_watch" });
  });

  it("finishes a series with its last real episode, and forgets the minute of it", () => {
    const place = { season: 2, episode: 2, seconds: 5, length: 90, at: 1 };
    const nearly = tracked({
      status: "currently_watching",
      watchedEpisodes: [{ season: 1, ranges: [[1, 12]] }, { season: 2, ranges: [[1, 1]] }],
      positions: [place],
    });
    expect(after(nearly, episodes([2], true, 2))).toMatchObject({ status: "watched", positions: [] });
  });

  it("does not finish a series with marks for episodes that do not exist", () => {
    const invented = tracked({ watchedEpisodes: [{ season: 1, ranges: [[1, 15]] }] });
    expect(after(invented, episodes([1], true, 2))).toMatchObject({ status: "currently_watching" });
  });

  it("marks a season, and everything up to an episode", () => {
    expect(after(tracked(), { type: "season", season: 1, lastEpisode: 12 })!.watchedEpisodes).toEqual([
      { season: 1, ranges: [[1, 12]] },
    ]);
    expect(after(tracked(), { type: "upTo", season: 2, episode: 1 })!.watchedEpisodes).toEqual([
      { season: 1, ranges: [[1, 12]] },
      { season: 2, ranges: [[1, 1]] },
    ]);
  });

  it("uses the real numbers of a season that goes on from the one before", () => {
    const seasons = [
      { seasonNumber: 1, episodeCount: 61 },
      { seasonNumber: 2, episodeCount: 16, firstEpisode: 62 },
      { seasonNumber: 3, episodeCount: 10, firstEpisode: 78 },
    ];
    const press = (change: TitleChange) =>
      applyChange(tracked(), { tmdbId: 202, mediaType: "tv" }, change, { totalEpisodes: 87, seasons })!.watchedEpisodes;

    expect(press({ type: "season", season: 2, lastEpisode: 3 })).toEqual([{ season: 2, ranges: [[62, 64]] }]);
    expect(press({ type: "upTo", season: 3, episode: 79 })).toEqual([
      { season: 1, ranges: [[1, 61]] },
      { season: 2, ranges: [[62, 77]] },
      { season: 3, ranges: [[78, 79]] },
    ]);
  });

  it("sets a movie, a rating, notifications and an own status", () => {
    const seen = applyChange(movie(), { tmdbId: 202, mediaType: "movie" }, { type: "movie", watched: true });
    expect(seen!.status).toBe("watched");
    expect(
      after(
        tracked(),
        { type: "rating", rating: 8.5 },
        { type: "notify", notify: true },
        { type: "override", override: "on_hold" }
      )
    ).toMatchObject({ rating: 8.5, notify: true, override: "on_hold" });
  });
});

describe("What is sent for a press", () => {
  const send = (change: TitleChange) =>
    requestFor({ tmdbId: 202, mediaType: change.type === "movie" ? "movie" : "tv" }, change, size);

  it.each<[TitleChange, string, string, object | undefined]>([
    [
      episodes([3, 4]),
      "PUT",
      "/api/tracking/episode",
      {
        tmdbId: 202,
        watched: true,
        episodes: [
          { seasonNumber: 1, episodeNumber: 3 },
          { seasonNumber: 1, episodeNumber: 4 },
        ],
      },
    ],
    [{ type: "movie", watched: false }, "PUT", "/api/tracking/movie", { tmdbId: 202, watched: false }],
    [
      { type: "add", info, notify: true },
      "POST",
      "/api/tracking",
      { tmdbId: 202, mediaType: "tv", ...info, notify: true },
    ],
    [{ type: "remove" }, "DELETE", "/api/tracking?tmdbId=202&mediaType=tv", undefined],
    [
      { type: "season", season: 1, lastEpisode: 12 },
      "POST",
      "/api/tracking/season",
      { tmdbId: 202, seasonNumber: 1, maxAiredEpisode: 12, totalAiredSeriesEpisodes: 14 },
    ],
    [
      { type: "upTo", season: 2, episode: 1 },
      "POST",
      "/api/tracking/all-up-to-here",
      {
        tmdbId: 202,
        targetSeason: 2,
        targetEpisode: 1,
        seasonEpisodeCounts: { 0: 2, 1: 12, 2: 2 },
        totalAiredSeriesEpisodes: 14,
      },
    ],
    [{ type: "rating", rating: null }, "POST", "/api/tracking/rating", { tmdbId: 202, mediaType: "tv", rating: null }],
    [{ type: "notify", notify: true }, "POST", "/api/tracking/notify", { tmdbId: 202, mediaType: "tv", notify: true }],
    [
      { type: "override", override: "dropped" },
      "POST",
      "/api/tracking/override",
      { tmdbId: 202, mediaType: "tv", override: "dropped" },
    ],
  ])("%j", (change, method, url, body) => {
    expect(send(change)).toEqual({ method, url, body });
  });
});

describe("What a press does to Home", () => {
  const next = (season: number, ...list: number[]) =>
    list.map((episode) => ({ season, episode, name: null, airDate: null, stillPath: null, isAired: true }));
  const home = (item: Partial<HomeSummary["nowShowing"][number]> = {}): HomeSummary => ({
    nowShowing: [
      {
        id: "a",
        tmdbId: 202,
        title: "Northern Lights",
        posterPath: null,
        backdropPath: null,
        episodes: next(1, 11, 12),
        watchedCount: 10,
        totalEpisodes: 12,
        ...item,
      },
    ],
    upcoming: [{ tmdbId: 202, title: "Northern Lights", season: 2, episode: 1, airDate: "2030-01-01", backdropPath: null }],
    counts: { want_to_watch: 1, currently_watching: 1, watched: 1 },
  });
  const press = (summary: HomeSummary, change: TitleChange, mediaType: "tv" | "movie" = "tv") =>
    applyToHome(summary, { tmdbId: 202, mediaType }, change);

  it("moves on to the next episode, and only once", () => {
    const once = press(home(), episodes([11]));
    expect(once.nowShowing[0]).toMatchObject({ episodes: next(1, 12), watchedCount: 11 });
    expect(press(once, episodes([11]))).toEqual(once);
  });

  it("takes a series away with its last episode", () => {
    const done = press(press(home(), episodes([11])), episodes([12]));
    expect(done.nowShowing).toEqual([]);
    expect(done.counts).toEqual({ want_to_watch: 1, currently_watching: 0, watched: 2 });
  });

  it("keeps a series that has more than was sent", () => {
    const more = press(home({ episodes: next(1, 11), totalEpisodes: 40 }), episodes([11]));
    expect(more.nowShowing[0]).toMatchObject({ episodes: [], watchedCount: 11 });
  });

  it.each<TitleChange>([{ type: "remove" }, { type: "override", override: "dropped" }])("takes it away for %j", (change) => {
    expect(press(home(), change).nowShowing).toEqual([]);
  });

  it("leaves a movie with the same number alone", () => {
    const summary = home();
    expect(press(summary, { type: "remove" }, "movie")).toEqual(summary);
  });
});

describe("What a press does to the lists", () => {
  const library = { items: [movie({ tmdbId: 1 }), tracked()], counts: { wantToWatch: 2, currentlyWatching: 0, watched: 0, total: 2 } };

  it("moves a title to its new list and counts again", () => {
    const now = applyToLibrary(library, { tmdbId: 202, mediaType: "tv" }, tracked({ status: "currently_watching" }));
    expect(now.counts).toEqual({ wantToWatch: 1, currentlyWatching: 1, watched: 0, total: 2 });
    expect(now.items.map(({ tmdbId }) => tmdbId)).toEqual([202, 1]);
  });

  it("takes a removed title away", () => {
    expect(applyToLibrary(library, { tmdbId: 202, mediaType: "tv" }, null).items).toHaveLength(1);
  });
});
