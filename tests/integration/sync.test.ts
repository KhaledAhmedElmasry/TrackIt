// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { MongoNetworkError, ObjectId } from "mongodb";
import { GET, POST } from "@/app/api/sync/route";
import { GET as exportLibrary } from "@/app/api/user/export/route";
import { POST as importLibrary } from "@/app/api/user/import/route";
import { createSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/mongodb";
import { ensureIndexes } from "@/lib/db/init-indexes";
import { hashToken } from "@/lib/security/crypto";
import { KeyService } from "@/lib/services/key.service";
import { TrackingService } from "@/lib/services/tracking.service";
import type { SessionDocument, TrackedItemDocument } from "@/lib/models/types";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { knowSeason, knowSeries } from "./site";

const DAY = 24 * 60 * 60 * 1000;
const cookieJar = vi.hoisted(() => new Map<string, { value: string; maxAge?: number }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => cookieJar.get(name),
    set: (name: string, value: string, options: { maxAge?: number }) => cookieJar.set(name, { value, ...options }),
  }),
}));

const send = async (...changes: object[]) => {
  const body = JSON.stringify({ changes });
  const response = await POST(new NextRequest("http://localhost/api/sync", { method: "POST", body }));
  return { status: response.status, ...(await response.json()) };
};
const read = async () => {
  const response = await GET();
  return { status: response.status, ...(await response.json()) };
};

const movie = (video: object, title: object = {}) => ({
  tmdbId: 101,
  mediaType: "movie",
  title: "Copper Tide",
  posterPath: "/copper.jpg",
  yearRange: "1990",
  videos: [{ at: 1000, ...video }],
  ...title,
});
const series = (...videos: object[]) => ({
  ...movie({}),
  tmdbId: 202,
  mediaType: "tv",
  title: "Northern Lights",
  videos: videos.map((video) => ({ season: 1, at: 1000, ...video })),
});
const stopped = { position: { seconds: 60, length: 2700 } };

describe.skipIf(!hasTestDatabase)("Syncing with Forgaya", () => {
  let userId: ObjectId;

  const items = async () => (await getDb()).collection<TrackedItemDocument>("tracked_items");
  const saved = async (tmdbId: number) => (await (await items()).findOne({ userId, tmdbId }))!;
  const sessions = async () => (await getDb()).collection<SessionDocument>("sessions");
  const knowEpisodes = async (totalEpisodes: number) =>
    (await getDb()).collection("metadata_cache").insertOne({
      cacheKey: "tmdb:detail:tv:202",
      data: { totalEpisodes },
      expiresAt: new Date(Date.now() + DAY),
    });
  const addToList = (tmdbId: number, mediaType: "movie" | "tv", notify = false) =>
    TrackingService.addTitle({ userId, tmdbId, mediaType, notify, snapshot: { title: "Listed", posterPath: null } });

  const signIn = async (email: string) => {
    const user = { email, isVerified: true, createdAt: new Date() };
    userId = (await (await getDb()).collection("users").insertOne(user)).insertedId;
    cookieJar.set("wt_session", { value: await createSession(userId) });
  };

  beforeAll(async () => {
    useTestDatabase();
    process.env.MASTER_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
    await ensureIndexes();
  });
  afterAll(removeTestDatabase);

  beforeEach(async () => {
    cookieJar.clear();
    vi.restoreAllMocks();
    await (await getDb()).collection("metadata_cache").deleteMany({});
    // No test may ask the real TMDB
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no internet"));
    await signIn(`${new ObjectId()}@example.com`);
  });

  describe("GET /api/sync", () => {
    it("gives the account and its titles", async () => {
      await send(movie(stopped), series({ episode: 1, watched: true }, { episode: 2, ...stopped }));
      const { status, data } = await read();

      expect(status).toBe(200);
      expect(data.user).toEqual({ email: expect.stringContaining("@example.com"), isVerified: true });
      expect(data.items).toEqual([
        {
          tmdbId: 101,
          mediaType: "movie",
          addedAt: Math.floor((await saved(101)).createdAt.getTime() / 1000),
          changedAt: Math.floor((await saved(101)).updatedAt.getTime() / 1000),
          watched: false,
          watchedEpisodes: [],
          positions: [{ seconds: 60, length: 2700, at: 1000 }],
        },
        {
          tmdbId: 202,
          mediaType: "tv",
          addedAt: expect.any(Number),
          changedAt: expect.any(Number),
          watched: false,
          watchedEpisodes: [{ season: 1, ranges: [[1, 1]] }],
          positions: [{ season: 1, episode: 2, seconds: 60, length: 2700, at: 1000 }],
          notify: true,
          title: "Northern Lights",
          posterPath: "/copper.jpg",
        },
      ]);
    });

    it("gives a series its name and poster, for Forgaya's list of switches", async () => {
      const snapshot = { title: "Harbor Nights", posterPath: "/harbor.jpg" };
      await TrackingService.addTitle({ userId, tmdbId: 202, mediaType: "tv", notify: true, snapshot });
      await addToList(101, "movie");
      const { items: given } = (await read()).data;
      expect(given[0]).toMatchObject({ tmdbId: 202, title: "Harbor Nights", posterPath: "/harbor.jpg" });
      expect(given[1]).not.toHaveProperty("title");
    });

    it("reads titles from before there were places, and titles on hold", async () => {
      await addToList(101, "movie");
      await TrackingService.setOverride(userId, 101, "movie", "on_hold");
      const { data } = await read();
      expect(data.items).toMatchObject([{ tmdbId: 101, watched: false, positions: [] }]);
    });

    it("tells a title that was removed and added again from one that only changed", async () => {
      const longAgo = new Date("2026-01-01T00:00:00Z");
      await send(movie({ watched: true }), series({ episode: 1, watched: true }));
      await (await items()).updateMany({ userId }, { $set: { createdAt: longAgo } });
      const today = Math.floor(Date.now() / 1000);

      await TrackingService.removeTitle(userId, 101, "movie");
      await addToList(101, "movie");
      const { data } = await send(series({ episode: 2, watched: true }));
      expect(data.items[0].addedAt).toBe(longAgo.getTime() / 1000);

      const added = Object.fromEntries((await read()).data.items.map((i: { tmdbId: number; addedAt: number }) => [i.tmdbId, i.addedAt]));
      expect(added[202]).toBe(longAgo.getTime() / 1000);
      expect(added[101]).toBeGreaterThanOrEqual(today);
    });

    it("never gives the titles of someone else", async () => {
      await send(movie({ watched: true }));
      await signIn(`${new ObjectId()}@example.com`);
      expect((await read()).data.items).toEqual([]);
      expect((await send(movie({ watched: false }))).data.items).toEqual([]);
    });
  });

  describe("signing in", () => {
    it("answers 401 with no sign-in and with one that ended", async () => {
      await (await sessions()).updateOne({ userId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
      expect(await read()).toMatchObject({ status: 401, error: { code: "UNAUTHORIZED" } });
      cookieJar.clear();
      expect(await read()).toMatchObject({ status: 401, error: { code: "UNAUTHORIZED" } });
      expect(await send(movie({ watched: true }))).toMatchObject({ status: 401 });
    });

    it.each([
      { left: 14, renewed: true },
      { left: 16, renewed: false },
    ])("with $left days left, renewed to 30 days: $renewed", async ({ left, renewed }) => {
      const token = cookieJar.get("wt_session")!.value;
      await (await sessions()).updateOne({ userId }, { $set: { expiresAt: new Date(Date.now() + left * DAY) } });
      await read();

      const session = await (await sessions()).findOne({ sessionTokenHash: hashToken(token) });
      expect(Math.round((session!.expiresAt.getTime() - Date.now()) / DAY)).toBe(renewed ? 30 : left);
      expect(cookieJar.get("wt_session")!.value).toBe(token);
      expect(cookieJar.get("wt_session")!.maxAge).toBe(renewed ? (30 * DAY) / 1000 : undefined);
    });
  });

  describe("POST /api/sync, movies", () => {
    it("adds a started movie to Currently watching, and finishes it", async () => {
      const { data } = await send(movie(stopped));
      expect(data.items).toMatchObject([{ tmdbId: 101, watched: false, positions: [{ seconds: 60 }] }]);
      expect(await saved(101)).toMatchObject({
        status: "currently_watching",
        notify: false,
        minimalSnapshot: { title: "Copper Tide", posterPath: "/copper.jpg", yearRange: "1990" },
      });

      await send(movie({ at: 2000, watched: true, position: null }));
      expect(await saved(101)).toMatchObject({ status: "watched", positions: [] });
    });

    it("sets watched, and is not a switch", async () => {
      await send(movie({ watched: true }));
      await send(movie({ watched: true, at: 2000 }));
      expect((await saved(101)).status).toBe("watched");
      await send(movie({ watched: false, at: 3000 }));
      expect((await saved(101)).status).toBe("want_to_watch");
    });

    it("changes nothing when the same is sent twice", async () => {
      const changes = [movie(stopped), series({ episode: 1, watched: true }, { episode: 2, ...stopped })];
      const first = await send(...changes);
      const before = await (await items()).find({ userId }).toArray();
      const second = await send(...changes);
      expect(second).toEqual(first);
      expect(await (await items()).find({ userId }).toArray()).toEqual(before);
    });

    it("does not add a title only to say that it was not watched", async () => {
      expect((await send(movie({ watched: false, position: null }))).data.items).toEqual([]);
      expect(await (await items()).countDocuments({ userId })).toBe(0);
    });

    it("leaves the rating, the hold and the name of a title alone", async () => {
      await addToList(101, "movie");
      await TrackingService.setRating(userId, 101, "movie", 8.5);
      await TrackingService.setOverride(userId, 101, "movie", "on_hold");
      await send(movie({ watched: true }));
      expect(await saved(101)).toMatchObject({
        status: "watched",
        rating: 8.5,
        override: "on_hold",
        minimalSnapshot: { title: "Listed" },
      });
    });

    it("takes the same title twice in one body", async () => {
      const { data } = await send(movie(stopped), movie({ at: 2000, watched: true, position: null }));
      expect(data.items).toHaveLength(1);
      expect(data.items[0]).toMatchObject({ watched: true, positions: [] });
    });
  });

  describe("POST /api/sync, series", () => {
    it("has its alerts on when it is added, and when it is started from the list", async () => {
      await send(series({ episode: 1, ...stopped }));
      expect(await saved(202)).toMatchObject({ status: "currently_watching", notify: true });

      await addToList(203, "tv");
      await send({ ...series({ episode: 1, watched: true }), tmdbId: 203 });
      expect(await saved(203)).toMatchObject({ status: "currently_watching", notify: true });
    });

    it("leaves alerts off for a series that is being watched already", async () => {
      await send(series({ episode: 1, watched: true }));
      await TrackingService.setNotify(userId, 202, "tv", false);
      await send(series({ episode: 2, watched: true }));
      expect((await saved(202)).notify).toBe(false);
    });

    it("is watched when all its episodes are, by the number that TMDB gave", async () => {
      await knowEpisodes(2);
      await send(series({ episode: 1, watched: true }));
      expect((await saved(202)).status).toBe("currently_watching");
      await send(series({ episode: 2, watched: true }));
      expect((await saved(202)).status).toBe("watched");
    });

    it("asks TMDB with the user's own key when the number is not known here", async () => {
      await KeyService.saveKey(userId, "tmdb", "made-up-key");
      const answer = { id: 202, name: "Northern Lights", number_of_episodes: 1 };
      const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(answer));
      await send(series({ episode: 1, watched: true }));
      expect(String(fetch.mock.calls[0][0])).toContain("/tv/202?api_key=made-up-key");
      expect((await saved(202)).status).toBe("watched");
    });

    it("keeps a finished series when the number of episodes can not be had", async () => {
      await knowEpisodes(2);
      await send(series({ episode: 1, watched: true }, { episode: 2, watched: true }));
      await (await getDb()).collection("metadata_cache").deleteMany({});

      await send(series({ season: 0, episode: 1, watched: true }));
      expect((await saved(202)).status).toBe("watched");
      await send(series({ episode: 2, watched: false }));
      expect((await saved(202)).status).toBe("currently_watching");
    });
  });

  describe("changes at the same moment", () => {
    it("loses none of ten that are sent at once", async () => {
      await send(series({ episode: 1, watched: true }));
      const episodes = Array.from({ length: 10 }, (_, i) => i + 2);
      const answers = await Promise.all(episodes.map((episode) => send(series({ episode, watched: true }))));
      expect(answers.map((a) => a.status)).toEqual(episodes.map(() => 200));
      expect((await saved(202)).watchedEpisodes).toEqual([{ season: 1, ranges: [[1, 11]] }]);
    });

    it("loses none when the clock stands still", async () => {
      await send(series({ episode: 1, watched: true }));
      vi.spyOn(Date, "now").mockReturnValue((await saved(202)).updatedAt.getTime());
      await Promise.all([2, 3, 4, 5].map((episode) => send(series({ episode, watched: true }))));
      expect((await saved(202)).watchedEpisodes).toEqual([{ season: 1, ranges: [[1, 5]] }]);
    });

    it("loses none when a new title is sent twice at once", async () => {
      await Promise.all([send(series({ episode: 1, watched: true })), send(series({ episode: 2, watched: true }))]);
      expect((await saved(202)).watchedEpisodes).toEqual([{ season: 1, ranges: [[1, 2]] }]);
    });

    it("loses none between the site and Forgaya", async () => {
      await addToList(202, "tv");
      const tick = (episodeNumber: number) =>
        TrackingService.toggleEpisode({ userId, tmdbId: 202, seasonNumber: 1, episodeNumber, totalAiredEpisodes: 20 });
      await Promise.all([tick(1), send(series({ episode: 2, watched: true })), tick(3), send(series({ episode: 4, watched: true }))]);
      expect((await saved(202)).watchedEpisodes).toEqual([{ season: 1, ranges: [[1, 4]] }]);
    });
  });

  describe("the site's own buttons", () => {
    it("removes the place of a movie that is marked as watched", async () => {
      await send(movie(stopped));
      const item = await TrackingService.toggleMovieWatched(userId, 101);
      expect(item).toMatchObject({ status: "watched", positions: [] });
      expect((await TrackingService.toggleMovieWatched(userId, 101)).status).toBe("want_to_watch");
    });

    it("removes the places of the episodes that are ticked, and keeps the others", async () => {
      await send(series({ episode: 1, ...stopped }, { episode: 2, ...stopped }, { episode: 5, ...stopped }));
      const title = { userId, tmdbId: 202 };
      const places = (item: TrackedItemDocument) => item.positions!.map((p) => p.episode);

      const tick = { ...title, seasonNumber: 1, episodeNumber: 1, totalAiredEpisodes: 20 };
      expect(places(await TrackingService.toggleEpisode(tick))).toEqual([2, 5]);
      const upTo = { ...title, targetSeason: 1, targetEpisode: 3, seasonEpisodeCounts: {}, totalAiredSeriesEpisodes: 20 };
      expect(places(await TrackingService.markAllUpToHere(upTo))).toEqual([5]);
      const season = { ...title, seasonNumber: 1, maxAiredEpisode: 10, totalAiredSeriesEpisodes: 20 };
      expect(places(await TrackingService.markSeasonWatched(season))).toEqual([]);
    });

    it("keeps a series in Currently watching while an episode is in the middle", async () => {
      await send(series({ episode: 1, watched: true }, { episode: 2, ...stopped }));
      const untick = { userId, tmdbId: 202, seasonNumber: 1, episodeNumber: 1, totalAiredEpisodes: 20 };
      expect((await TrackingService.toggleEpisode(untick)).status).toBe("currently_watching");
    });

    it("shows the started episode as the next one on the home screen", async () => {
      await knowSeries({ 1: 8, 2: 8 });
      await knowSeason(2, 1, 8);
      await send(series({ season: 2, episode: 3, ...stopped }));
      const { nowShowing } = await TrackingService.getHomeSummary(userId);
      expect(nowShowing[0].episodes[0]).toMatchObject({ season: 2, episode: 3 });
    });
  });

  describe("export and import", () => {
    const restore = async (file: { library: object[] }) => {
      const body = JSON.stringify(file);
      return importLibrary(new NextRequest("http://localhost/api/user/import", { method: "POST", body }));
    };

    it("brings the places back into an empty account", async () => {
      await send(movie(stopped), series({ episode: 1, watched: true }, { episode: 2, ...stopped }));
      const before = await read();
      const file = await (await exportLibrary()).json();

      await signIn(`${new ObjectId()}@example.com`);
      expect((await restore(file)).status).toBe(200);
      const withoutTime = (items: object[]) => items.map((item) => ({ ...item, addedAt: 0, changedAt: 0 }));
      expect(withoutTime((await read()).data.items)).toEqual(withoutTime(before.data.items));
      expect((await saved(101)).status).toBe("currently_watching");
    });

    it("adds a removed title anew, and does not add one that is still there", async () => {
      const longAgo = new Date("2026-01-01T00:00:00Z");
      await send(movie({ watched: true }), series({ episode: 1, watched: true }));
      await (await items()).updateMany({ userId }, { $set: { createdAt: longAgo } });
      const file = await (await exportLibrary()).json();

      await TrackingService.removeTitle(userId, 101, "movie");
      const now = Date.now();
      await restore(file);
      expect((await saved(101)).createdAt.getTime()).toBeGreaterThanOrEqual(now);
      expect((await saved(202)).createdAt).toEqual(longAgo);
    });

    it("keeps the newest places and every watched mark of both", async () => {
      await send(movie(stopped), series({ episode: 1, ...stopped }, { episode: 2, ...stopped }));
      const file = await (await exportLibrary()).json();
      const newer = { at: 2000, position: { seconds: 900, length: 2700 } };
      await send(movie(newer), series({ episode: 1, at: 2000, watched: true }, { episode: 2, ...newer }));

      await restore(file);
      expect(await saved(101)).toMatchObject({ status: "currently_watching", positions: [{ seconds: 900 }] });
      expect((await saved(202)).positions).toMatchObject([{ episode: 2, seconds: 900 }]);
    });

    it("reads a file from before there were places", async () => {
      await send(movie({ watched: true }));
      const file = await (await exportLibrary()).json();
      delete file.library[0].positions;
      expect((await restore(file)).status).toBe(200);
      expect((await saved(101)).status).toBe("watched");
    });
  });

  describe("what can not work", () => {
    it("waits for a slow TMDB only once", async () => {
      await KeyService.saveKey(userId, "tmdb", "made-up-key");
      vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
      const many = Array.from({ length: 12 }, (_, i) => ({ ...series({ episode: 1, watched: true }), tmdbId: 300 + i }));
      const start = Date.now();
      expect((await send(...many)).data.items).toHaveLength(12);
      expect(Date.now() - start).toBeLessThan(7000);
    }, 15_000);

    it("answers 503 when the database goes away in the middle", async () => {
      const lost = new MongoNetworkError("connection closed");
      vi.spyOn(TrackingService, "changeTitle").mockRejectedValue(lost);
      expect(await send(movie({ watched: true }))).toMatchObject({ status: 503, error: { code: "SERVICE_UNAVAILABLE" } });
    });

    it("answers 400 to a body that is wrong or no JSON", async () => {
      expect(await send(movie({ season: 1, episode: 1 }))).toMatchObject({ status: 400, error: { code: "VALIDATION_ERROR" } });
      const broken = new NextRequest("http://localhost/api/sync", { method: "POST", body: "{" });
      expect((await POST(broken)).status).toBe(400);
    });
  });
});
