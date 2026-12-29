// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { POST as markUpTo } from "@/app/api/tracking/all-up-to-here/route";
import { POST as toggleEpisode, PUT as setEpisodes } from "@/app/api/tracking/episode/route";
import { PUT as setMovie } from "@/app/api/tracking/movie/route";
import { POST as markSeason } from "@/app/api/tracking/season/route";
import { POST as setRating } from "@/app/api/tracking/rating/route";
import { POST as importLibrary } from "@/app/api/user/import/route";
import { ensureIndexes } from "@/lib/db/init-indexes";
import type { SeasonWatchRange } from "@/lib/models/types";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { call, follow, forgetTmdb, items, knowSeason, knowSeries, newViewer } from "./site";

const cookieJar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => cookieJar.get(name) }) }));

describe.skipIf(!hasTestDatabase)("The site's own marks", () => {
  let userId: ObjectId;

  const saved = async (tmdbId = 202) => (await (await items()).findOne({ userId, tmdbId }))!;
  const mark = (watched: boolean, ...episodes: [number, number][]) =>
    call(setEpisodes, {
      tmdbId: 202,
      watched,
      episodes: episodes.map(([seasonNumber, episodeNumber]) => ({ seasonNumber, episodeNumber })),
    });
  const season = (number: number, ...ranges: [number, number][]): SeasonWatchRange => ({ season: number, ranges });

  beforeAll(async () => {
    useTestDatabase();
    await ensureIndexes();
  });
  afterAll(removeTestDatabase);

  beforeEach(async () => {
    vi.restoreAllMocks();
    // No test may ask the real TMDB
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no internet"));
    await forgetTmdb();
    const viewer = await newViewer();
    userId = viewer.userId;
    cookieJar.set("wt_session", { value: viewer.cookie });
  });

  describe("PUT /api/tracking/episode", () => {
    beforeEach(async () => {
      await knowSeries({ 0: 2, 1: 12 });
      await knowSeason(1, 1, 12);
    });

    it("takes a mark away from a finished series that also holds marks that are not real", async () => {
      await follow(userId, { status: "watched", watchedEpisodes: [season(1, [1, 15])] });
      const { data } = await mark(false, [1, 12]);
      expect(data.item).toMatchObject({
        status: "currently_watching",
        watchedEpisodes: [season(1, [1, 11], [13, 15])],
      });
    });

    it("sets several episodes at once, and gives the title", async () => {
      await follow(userId, { status: "want_to_watch", notify: false });
      const { status, data } = await mark(true, [1, 1], [1, 2], [1, 5]);

      expect(status).toBe(200);
      expect(data.item).toMatchObject({
        status: "currently_watching",
        notify: true,
        watchedEpisodes: [season(1, [1, 2], [5, 5])],
      });
    });

    it("changes nothing the second time, so a press that is sent again is safe", async () => {
      await follow(userId);
      await mark(true, [1, 1]);
      const before = await saved();
      expect((await mark(true, [1, 1])).status).toBe(200);
      expect(await saved()).toEqual(before);
    });

    it("takes marks away", async () => {
      await follow(userId, { status: "watched", watchedEpisodes: [season(1, [1, 12])] });
      await mark(false, [1, 12], [1, 3]);
      expect(await saved()).toMatchObject({
        status: "currently_watching",
        watchedEpisodes: [season(1, [1, 2], [4, 11])],
      });
    });

    it("makes a series watched with its last episode", async () => {
      await follow(userId, { watchedEpisodes: [season(1, [1, 11])] });
      await mark(true, [1, 12]);
      expect((await saved()).status).toBe("watched");
    });

    it.each([
      ["an episode after the last one", [1, 13]],
      ["a season that does not exist", [2, 1]],
    ] as [string, [number, number]][])("refuses %s", async (_name, episode) => {
      await follow(userId, { watchedEpisodes: [season(1, [1, 11])] });
      const { status, error } = await mark(true, [1, 12], episode);

      expect({ status, code: error.code }).toEqual({ status: 400, code: "VALIDATION_ERROR" });
      expect(error.message).toMatch(/does not exist/);
      expect((await saved()).watchedEpisodes).toEqual([season(1, [1, 11])]);
    });

    it("can take away a mark for an episode that does not exist", async () => {
      await follow(userId, { watchedEpisodes: [season(1, [1, 14])] });
      expect((await mark(false, [1, 14])).status).toBe(200);
      expect((await saved()).watchedEpisodes).toEqual([season(1, [1, 13])]);
    });

    it("removes the place of an episode that is watched now", async () => {
      const place = (episode: number) => ({ season: 1, episode, seconds: 60, length: 2700, at: 1000 });
      await follow(userId, { positions: [place(1), place(2)] });
      await mark(true, [1, 1]);
      expect((await saved()).positions).toEqual([place(2)]);
    });

    it("knows the numbers of a season that go on from the season before", async () => {
      await knowSeries({ 1: 61, 2: 16 });
      await knowSeason(2, 62, 77);
      await follow(userId);
      expect((await mark(true, [2, 62])).status).toBe(200);
      expect((await mark(true, [2, 1])).status).toBe(400);
    });

    it("takes the mark when nobody can say what exists, and keeps a finished series finished", async () => {
      await forgetTmdb();
      await follow(userId, { status: "watched", watchedEpisodes: [season(1, [1, 12])] });
      expect((await mark(true, [0, 1])).status).toBe(200);
      expect((await saved()).status).toBe("watched");
      await mark(false, [1, 12]);
      expect((await saved()).status).toBe("currently_watching");
    });

    it("answers 404 for a series that is on no list", async () => {
      expect(await mark(true, [1, 1])).toMatchObject({ status: 404, error: { code: "NOT_FOUND" } });
    });

    it.each(['{"tmdbId":202,"watched":true,"episodes":[]}', '{"tmdbId":202,"episodes":[{}]}', "not json"])(
      "refuses the body %s",
      async (body) => {
        expect(await call(setEpisodes, body)).toMatchObject({ status: 400, error: { code: "VALIDATION_ERROR" } });
      }
    );

    it("loses none of ten presses at once", async () => {
      await follow(userId);
      const presses = Array.from({ length: 10 }, (_, index) => mark(true, [1, index + 1]));
      expect((await Promise.all(presses)).map(({ status }) => status)).toEqual(Array(10).fill(200));
      expect((await saved()).watchedEpisodes).toEqual([season(1, [1, 10])]);
    });
  });

  describe("PUT /api/tracking/movie", () => {
    beforeEach(() => follow(userId, { tmdbId: 101, mediaType: "movie", status: "want_to_watch" }));
    const markMovie = (watched: boolean) => call(setMovie, { tmdbId: 101, watched });

    it("sets it, and is not a switch", async () => {
      expect((await markMovie(true)).data.item.status).toBe("watched");
      const before = await saved(101);
      await markMovie(true);
      expect(await saved(101)).toEqual(before);
      expect((await markMovie(false)).data.item.status).toBe("want_to_watch");
    });

    it("answers 404 for a movie that is on no list", async () => {
      expect((await call(setMovie, { tmdbId: 999, watched: true })).status).toBe(404);
    });
  });

  describe("the buttons of a page that was open before", () => {
    const toggle = (episodeNumber: number) =>
      call(toggleEpisode, { tmdbId: 202, seasonNumber: 1, episodeNumber, totalAiredEpisodes: 0 }, "POST");

    it("can not add an episode that does not exist", async () => {
      await knowSeries({ 1: 12 });
      await knowSeason(1, 1, 12);
      await follow(userId, { watchedEpisodes: [season(1, [1, 12])] });
      expect((await toggle(13)).status).toBe(400);
    });

    it("finish a series, though they send no number of episodes", async () => {
      await knowSeries({ 1: 12 });
      await follow(userId, { watchedEpisodes: [season(1, [1, 11])] });
      expect((await toggle(12)).data.item.status).toBe("watched");
    });
  });

  describe("marking many", () => {
    const upTo = (targetSeason: number, targetEpisode: number) => {
      const seasonEpisodeCounts = { "1": 61, "2": 16 };
      const body = { tmdbId: 202, targetSeason, targetEpisode, seasonEpisodeCounts, totalAiredSeriesEpisodes: 77 };
      return call(markUpTo, body, "POST");
    };
    const whole = (seasonNumber: number, maxAiredEpisode: number) =>
      call(markSeason, { tmdbId: 202, seasonNumber, maxAiredEpisode, totalAiredSeriesEpisodes: 77 }, "POST");

    it("uses the real numbers of a season", async () => {
      await knowSeries({ 1: 61, 2: 16 });
      await knowSeason(1, 1, 61);
      await knowSeason(2, 62, 77, 1);
      await follow(userId);

      await whole(2, 15);
      expect((await saved()).watchedEpisodes).toEqual([season(2, [62, 76])]);
      await upTo(2, 64);
      expect((await saved()).watchedEpisodes).toEqual([season(2, [62, 76]), season(1, [1, 61])]);
      expect((await upTo(2, 5)).status).toBe(400);
    });

    it("counts from 1 when the season is not known", async () => {
      await follow(userId);
      await whole(1, 3);
      await upTo(2, 2);
      expect((await saved()).watchedEpisodes).toEqual([season(1, [1, 61]), season(2, [1, 2])]);
    });
  });

  it("an import does not bring a finished series back to Watching", async () => {
    await follow(userId, { status: "watched", watchedEpisodes: [season(1, [1, 12])] });
    const title = {
      tmdbId: 202,
      mediaType: "tv",
      status: "watched",
      minimalSnapshot: { tmdbId: 202, mediaType: "tv", title: "Northern Lights" },
      watchedEpisodes: [season(1, [1, 12])],
    };
    await call(importLibrary, { library: [title] }, "POST");
    expect((await saved()).status).toBe("watched");

    await knowSeries({ 1: 12, 2: 6 });
    await call(importLibrary, { library: [title] }, "POST");
    expect((await saved()).status).toBe("currently_watching");
  });

  it("needs a sign-in", async () => {
    const rate = () => call(setRating, { tmdbId: 202, mediaType: "tv", rating: 8 }, "POST");
    expect((await rate()).status).toBe(200);

    cookieJar.clear();
    expect(await rate()).toMatchObject({ status: 401, error: { code: "UNAUTHORIZED" } });
  });
});
