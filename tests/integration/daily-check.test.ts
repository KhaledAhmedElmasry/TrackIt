// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { GET } from "@/app/api/cron/daily/route";
import { getDb } from "@/lib/db/mongodb";
import { KeyService } from "@/lib/services/key.service";
import type { NotificationDocument, TrackedItemDocument } from "@/lib/models/types";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date();
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);
const day = (date: Date) => date.toISOString().slice(0, 10);

describe.skipIf(!hasTestDatabase)("The daily check for new episodes", () => {
  const userId = new ObjectId();
  const internet = vi.spyOn(globalThis, "fetch");

  const items = async () => (await getDb()).collection<TrackedItemDocument>("tracked_items");
  const saved = async (tmdbId: number) => (await (await items()).findOne({ userId, tmdbId }))!;
  const told = async () =>
    (await getDb())
      .collection<NotificationDocument>("notifications")
      .find({ userId })
      .map(({ title }) => title)
      .toArray();

  const run = async (query = "") => {
    const headers = { authorization: `Bearer ${process.env.CRON_SECRET}` };
    const response = await GET(new NextRequest(`http://localhost/api/cron/daily${query}`, { headers }));
    expect(response.status).toBe(200);
  };

  /** What the pretend TMDB says about the last episode of each series. */
  const last = new Map<number, object>();
  const airs = async (tmdbId: number, airDate: Date, season = 2, episode = 8) =>
    void last.set(tmdbId, { air_date: day(airDate), season_number: season, episode_number: episode, name: "Homeward" });
  const follow = async (tmdbId: number, changes: Partial<TrackedItemDocument> = {}) =>
    (await items()).insertOne({
      userId,
      tmdbId,
      mediaType: "tv",
      status: "currently_watching",
      override: null,
      notify: true,
      minimalSnapshot: { title: `Series ${tmdbId}`, posterPath: null },
      lastSeenAiredEpisode: null,
      watchedEpisodes: [{ season: 1, ranges: [[1, 3]] }],
      createdAt: NOW,
      updatedAt: daysAgo(1),
      ...changes,
    });

  beforeAll(() => {
    useTestDatabase();
    process.env.CRON_SECRET = "a-secret-for-the-daily-check";
    process.env.MASTER_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
    internet.mockImplementation(async (url) => {
      const id = Number(/\/tv\/(\d+)\?/.exec(String(url))?.[1]);
      return Response.json({ id, name: `Series ${id}`, last_episode_to_air: last.get(id) ?? null });
    });
  });
  beforeEach(async () => {
    await (await getDb()).collection("users").insertOne({
      _id: userId,
      email: "viewer@example.com",
      isVerified: true,
      // From before the phone alerts went
      ntfyTopic: "topic",
      barkKey: "a-made-up-bark-key",
      createdAt: NOW,
    });
    await KeyService.saveKey(userId, "tmdb", "a-made-up-tmdb-key");
  });
  afterEach(async () => {
    internet.mockClear();
    last.clear();
    for (const name of ["users", "tracked_items", "notifications", "metadata_cache"]) {
      await (await getDb()).collection(name).deleteMany({});
    }
  });
  afterAll(removeTestDatabase);

  it("runs once a day by itself", () => {
    expect(JSON.parse(readFileSync("vercel.json", "utf8")).crons).toContainEqual({
      path: "/api/cron/daily",
      schedule: expect.stringMatching(/^\d+ \d+ \* \* \*$/),
    });
  });

  it("deletes accounts that were never confirmed only when it is told to", async () => {
    const users = (await getDb()).collection("users");
    const never = { email: "never@example.com", isVerified: false, createdAt: daysAgo(8) };
    await users.insertOne(never);
    await run();
    expect(await users.countDocuments({ email: never.email })).toBe(1);
    await run("?accounts=delete");
    expect(await users.countDocuments({ email: never.email })).toBe(0);
    expect(await users.countDocuments({})).toBe(1);
  });

  it("says which episode is new", async () => {
    await airs(1, daysAgo(1));
    await follow(1, { lastSeenAiredEpisode: { seasonNumber: 2, episodeNumber: 7 } });
    await run();
    const told = await (await getDb()).collection("notifications").findOne({ userId });
    expect(told).toMatchObject({ tmdbId: 1, mediaType: "tv", seasonNumber: 2, episodeNumber: 8, episodeName: "Homeward" });
  });

  it("says nothing on the first day about series that were just added", async () => {
    await airs(1, daysAgo(900));
    await airs(2, daysAgo(20));
    await follow(1, { status: "watched", watchedEpisodes: [{ season: 2, ranges: [[1, 8]] }] });
    await follow(2);
    const before = await saved(1);

    await run();

    expect(await told()).toEqual([]);
    // Only the episode is remembered. A later change date would move the title on Home
    expect(await saved(1)).toEqual({
      ...before,
      lastSeenAiredEpisode: expect.objectContaining({ seasonNumber: 2, episodeNumber: 8 }),
    });
  });

  it("tells once about the next episode, and puts a finished series back under Watching", async () => {
    await airs(1, daysAgo(900));
    await follow(1, { status: "watched", watchedEpisodes: [{ season: 2, ranges: [[1, 8]] }] });
    await run();

    await airs(1, NOW, 3, 1);
    await run();
    await run();

    expect(await told()).toEqual(["New Episode: Series 1"]);
    // Only on the site. Nothing is sent to a phone
    // Nothing goes to a phone
    for (const [url] of internet.mock.calls) expect(String(url)).toMatch(/^https:\/\/api\.themoviedb\.org\//);
    expect((await saved(1)).status).toBe("currently_watching");
  });

  it("does not tell about an episode again after a special aired", async () => {
    await follow(1, { lastSeenAiredEpisode: { seasonNumber: 2, episodeNumber: 8 } });
    await airs(1, NOW, 0, 3);
    await run();
    await airs(1, daysAgo(3));
    await run();

    expect(await told()).toEqual([]);
  });

  it("is quiet about dropped series, and remembers what aired meanwhile", async () => {
    await airs(1, NOW);
    await follow(1, {
      override: "dropped",
      lastSeenAiredEpisode: { seasonNumber: 2, episodeNumber: 7 },
    });
    await run();
    await (await items()).updateOne({ tmdbId: 1 }, { $set: { override: null } });
    await run();

    expect(await told()).toEqual([]);
  });
});
