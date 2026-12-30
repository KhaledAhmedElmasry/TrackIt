// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongodb";
import { KeyService } from "@/lib/services/key.service";
import { TrackingService } from "@/lib/services/tracking.service";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { follow, isoDay, newViewer } from "./site";

/** What TMDB says about a series with a date ahead. */
const tmdb = (id: number, daysAhead: number) => ({
  id,
  name: `Series ${id}`,
  status: "Returning Series",
  number_of_episodes: 20,
  seasons: [{ season_number: 1, name: "Season 1", episode_count: 10 }, { season_number: 2, name: "Season 2", episode_count: 10 }],
  next_episode_to_air: { air_date: isoDay(daysAhead), season_number: 2, episode_number: 1, name: "Homeward" },
  last_episode_to_air: { air_date: isoDay(-300), season_number: 1, episode_number: 10, name: "The End" },
});

describe.skipIf(!hasTestDatabase)("Coming soon on Home", () => {
  let userId: ObjectId;
  let days: Record<number, number>;
  const upcoming = async () => (await TrackingService.getHomeSummary(userId)).upcoming.map(({ tmdbId }) => tmdbId);

  beforeAll(() => {
    useTestDatabase();
    process.env.MASTER_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
  });
  afterAll(removeTestDatabase);
  beforeEach(async () => {
    await (await getDb()).collection("metadata_cache").deleteMany({});
    ({ userId } = await newViewer());
    await KeyService.saveKey(userId, "tmdb", "a-made-up-tmdb-key");
    days = {};
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const id = Number(/\/tv\/(\d+)/.exec(String(url))?.[1]);
      return id in days ? Response.json(tmdb(id, days[id])) : Response.json({}, { status: 404 });
    });
  });

  it("has the new season of a series that was finished, though nobody opened its page today", async () => {
    days = { 301: 9, 302: 2 };
    for (const tmdbId of [301, 302]) await follow(userId, { tmdbId, status: "watched", watchedEpisodes: [{ season: 1, ranges: [[1, 10]] }] });
    expect(await upcoming()).toEqual([302, 301]);
  });

  it("leaves out what the viewer dropped or put on hold, and what they are not notified about", async () => {
    days = { 301: 1, 302: 2, 303: 3 };
    await follow(userId, { tmdbId: 301, override: "dropped" });
    await follow(userId, { tmdbId: 302, override: "on_hold" });
    await follow(userId, { tmdbId: 303, status: "watched", notify: false });
    expect(await upcoming()).toEqual([]);
  });
});
