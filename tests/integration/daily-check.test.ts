// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { GET } from "@/app/api/cron/daily/route";
import { getDb } from "@/lib/db/mongodb";
import { KeyService } from "@/lib/services/key.service";
import { NotificationService } from "@/lib/services/notification.service";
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
  const sendPush = vi.spyOn(NotificationService, "sendPush");

  const items = async () => (await getDb()).collection<TrackedItemDocument>("tracked_items");
  const saved = async (tmdbId: number) => (await (await items()).findOne({ userId, tmdbId }))!;
  const told = async () =>
    (await getDb())
      .collection<NotificationDocument>("notifications")
      .find({ userId })
      .map(({ title }) => title)
      .toArray();

  const run = async () => {
    const headers = { authorization: `Bearer ${process.env.CRON_SECRET}` };
    const response = await GET(new NextRequest("http://localhost/api/cron/daily", { headers }));
    expect(response.status).toBe(200);
  };

  /** What TMDB says about a series, from the shared cache, so nothing asks the real one. */
  const airs = async (tmdbId: number, airDate: Date, season = 2, episode = 8) => {
    const lastEpisodeToAir = { airDate: day(airDate), seasonNumber: season, episodeNumber: episode, name: "Homeward" };
    await (await getDb()).collection("metadata_cache").updateOne(
      { cacheKey: `tmdb:detail:tv:${tmdbId}` },
      { $set: { data: { title: `Series ${tmdbId}`, lastEpisodeToAir }, expiresAt: new Date(NOW.getTime() + DAY) } },
      { upsert: true }
    );
  };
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
    sendPush.mockResolvedValue({ ntfySent: true, barkSent: false });
  });
  beforeEach(async () => {
    await (await getDb()).collection("users").insertOne({
      _id: userId,
      email: "viewer@example.com",
      isVerified: true,
      ntfyTopic: "topic",
      createdAt: NOW,
    });
    await KeyService.saveKey(userId, "tmdb", "a-made-up-tmdb-key");
  });
  afterEach(async () => {
    sendPush.mockClear();
    for (const name of ["users", "tracked_items", "notifications", "metadata_cache"]) {
      await (await getDb()).collection(name).deleteMany({});
    }
  });
  afterAll(removeTestDatabase);

  it("says nothing on the first day about series that were just added", async () => {
    await airs(1, daysAgo(900));
    await airs(2, daysAgo(20));
    await follow(1, { status: "watched", watchedEpisodes: [{ season: 2, ranges: [[1, 8]] }] });
    await follow(2);
    const before = await saved(1);

    await run();

    expect(await told()).toEqual([]);
    expect(sendPush).not.toHaveBeenCalled();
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
    expect(sendPush).toHaveBeenCalledTimes(1);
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
