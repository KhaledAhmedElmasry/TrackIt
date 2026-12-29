// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { ensureIndexes } from "@/lib/db/init-indexes";
import type { SeasonWatchRange } from "@/lib/models/types";
import { KeyService } from "@/lib/services/key.service";
import { TrackingService } from "@/lib/services/tracking.service";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { follow, forgetTmdb, isoDay, items, knowSeason, knowSeries, newViewer } from "./site";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const season = (number: number, ...ranges: [number, number][]): SeasonWatchRange => ({ season: number, ranges });

describe.skipIf(!hasTestDatabase)("What Home offers to watch next", () => {
  let userId: ObjectId;

  const home = () => TrackingService.getHomeSummary(userId);
  const offered = async () =>
    (await home()).nowShowing.map(({ episodes }) => episodes.map((e) => `S${e.season} E${e.episode}`));
  const watch = (...watchedEpisodes: SeasonWatchRange[]) => follow(userId, { watchedEpisodes });

  beforeAll(async () => {
    useTestDatabase();
    process.env.MASTER_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
    await ensureIndexes();
  });
  afterAll(removeTestDatabase);
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no internet"));
    await forgetTmdb();
    ({ userId } = await newViewer());
  });

  it("the episodes after the last watched one, with their names", async () => {
    await knowSeries({ 1: 12 });
    await knowSeason(1, 1, 12, 1);
    await watch(season(1, [1, 9]));

    const { nowShowing } = await home();
    expect(nowShowing).toMatchObject([{ title: "Northern Lights", watchedCount: 9, totalEpisodes: 12 }]);
    expect(nowShowing[0].episodes).toEqual([
      { season: 1, episode: 10, name: "Part 10", airDate: isoDay(-10), stillPath: null, isAired: true },
      { season: 1, episode: 11, name: "Part 11", airDate: isoDay(-10), stillPath: null, isAired: true },
      { season: 1, episode: 12, name: "Part 12", airDate: isoDay(10), stillPath: null, isAired: false },
    ]);
  });

  it("the pictures of the series and of the episode", async () => {
    await knowSeries({ 1: 2 }, 202, { backdropPath: "/wide.jpg" });
    await knowSeason(1, 1, 2, 0, 202, { stillPath: "/still.jpg" });
    await watch(season(1, [1, 1]));
    expect((await home()).nowShowing).toMatchObject([
      { backdropPath: "/wide.jpg", episodes: [{ episode: 2, stillPath: "/still.jpg" }] },
    ]);
  });

  it("at most ten, and on into the next season", async () => {
    await knowSeries({ 0: 5, 1: 12, 2: 20 });
    await knowSeason(1, 1, 12);
    await knowSeason(2, 1, 20);
    await watch(season(1, [1, 10]));
    const [episodes] = await offered();
    expect(episodes).toHaveLength(10);
    expect(episodes.slice(0, 4)).toEqual(["S1 E11", "S1 E12", "S2 E1", "S2 E2"]);
  });

  it.each([
    ["all 12 episodes", [season(1, [1, 12])]],
    ["also 13, 14 and 15, which do not exist", [season(1, [1, 15])]],
    ["also a second season, which does not exist", [season(1, [1, 12]), season(2, [1, 2])]],
  ])("nothing after %s, and the series becomes watched", async (_name, watchedEpisodes) => {
    await knowSeries({ 1: 12 });
    await knowSeason(1, 1, 12);
    await watch(...watchedEpisodes);
    const [before] = await (await items()).find({ userId }).toArray();

    const { nowShowing, counts } = await home();
    expect(nowShowing).toEqual([]);
    expect(counts).toEqual({ want_to_watch: 0, currently_watching: 0, watched: 1 });
    expect(await (await items()).find({ userId }).toArray()).toEqual([{ ...before, status: "watched" }]);
  });

  it("nothing after the last one either when TMDB has to be asked again", async () => {
    await KeyService.saveKey(userId, "tmdb", "made-up-key");
    const episodes = Array.from({ length: 12 }, (_, i) => ({ episode_number: i + 1, season_number: 1, air_date: isoDay(-9) }));
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      Response.json(
        String(url).includes("/season/1")
          ? { season_number: 1, episodes }
          : { id: 202, number_of_episodes: 12, seasons: [{ season_number: 1, episode_count: 12 }] }
      )
    );
    await watch(season(1, [1, 11]));
    expect(await offered()).toEqual([["S1 E12"]]);

    await forgetTmdb();
    await (await items()).updateMany({ userId }, { $set: { watchedEpisodes: [season(1, [1, 12])] } });
    expect(await offered()).toEqual([]);
  });

  it("the skipped ones once there is nothing after the last", async () => {
    await knowSeries({ 1: 12 });
    await knowSeason(1, 1, 12);
    await watch(season(1, [1, 4], [6, 8], [10, 12]));
    expect(await offered()).toEqual([["S1 E5", "S1 E9"]]);
  });

  it("the skipped ones, not the marks for a season that does not exist", async () => {
    await knowSeries({ 1: 12 });
    await knowSeason(1, 1, 12);
    await watch(season(1, [1, 4], [6, 12]), season(2, [1, 5]));
    const { nowShowing } = await home();
    expect(nowShowing[0]).toMatchObject({ watchedCount: 11, episodes: [{ season: 1, episode: 5 }] });
  });

  it("the ones that are left, and not finished because of marks that are not real", async () => {
    await knowSeries({ 1: 12 });
    await knowSeason(1, 1, 12);
    await watch(season(1, [1, 10], [13, 15]));
    const { nowShowing, counts } = await home();
    expect(nowShowing[0].episodes.map((e) => e.episode)).toEqual([11, 12]);
    expect(nowShowing[0].watchedCount).toBe(10);
    expect(counts).toMatchObject({ currently_watching: 1, watched: 0 });
  });

  it("the real numbers of a season that go on from the season before", async () => {
    await knowSeries({ 1: 61, 2: 16 });
    await knowSeason(1, 1, 61);
    await knowSeason(2, 62, 77);
    await watch(season(1, [1, 61]));
    expect((await offered())[0][0]).toBe("S2 E62");
  });

  it("a later episode that was stopped in the middle", async () => {
    await knowSeries({ 1: 12 });
    await knowSeason(1, 1, 12);
    const positions = [{ season: 1, episode: 11, seconds: 60, length: 2700, at: 1000 }];
    await follow(userId, { watchedEpisodes: [season(1, [1, 2])], positions });
    expect(await offered()).toEqual([["S1 E11", "S1 E12"]]);
  });

  it("the first episode of a series that was only started in Forgaya", async () => {
    await knowSeries({ 1: 3 });
    await knowSeason(1, 1, 3);
    await follow(userId, { positions: [{ season: 1, episode: 1, seconds: 60, length: 2700, at: 1000 }] });
    expect(await offered()).toEqual([["S1 E1", "S1 E2", "S1 E3"]]);
  });

  it("keeps the series, without an episode, when TMDB can not say what exists", async () => {
    await watch(season(1, [1, 12]));
    expect(await offered()).toEqual([[]]);
  });

  it("does not wait long for a slow TMDB", async () => {
    await KeyService.saveKey(userId, "tmdb", "made-up-key");
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    for (let i = 0; i < 8; i++) await follow(userId, { tmdbId: 300 + i, watchedEpisodes: [season(1, [1, 2])] });
    const start = Date.now();
    expect(await offered()).toHaveLength(8);
    expect(Date.now() - start).toBeLessThan(3500);
  }, 15_000);
});
