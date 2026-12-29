// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import * as home from "@/app/api/tracking/home/route";
import * as tracking from "@/app/api/tracking/route";
import * as episode from "@/app/api/tracking/episode/route";
import * as season from "@/app/api/tracking/season/route";
import * as movie from "@/app/api/tracking/movie/route";
import * as rating from "@/app/api/tracking/rating/route";
import { ensureIndexes } from "@/lib/db/init-indexes";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { follow, forgetTmdb, items, knowSeason, knowSeries, newViewer } from "./site";

const cookieJar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => cookieJar.get(name) }) }));

type Route = Record<string, ((request: NextRequest) => Promise<Response>) | undefined>;
const ROUTES: Record<string, object> = {
  "/api/tracking": tracking,
  "/api/tracking/home": home,
  "/api/tracking/episode": episode,
  "/api/tracking/season": season,
  "/api/tracking/movie": movie,
  "/api/tracking/rating": rating,
};

/** The page's own code for presses, with the site's real calls and a real database behind it. */
describe.skipIf(!hasTestDatabase)("Presses, from the page to the database", () => {
  let userId: ObjectId;
  let viewer: string;
  let storage: Map<string, string>;
  let requests: string[];
  let beforeEachCall: (call: string) => Promise<void> | void;

  /** The page after it is opened or reloaded: only the storage stays. */
  const openPage = async () => {
    vi.resetModules();
    const [outbox, cache] = await Promise.all([import("@/lib/client/outbox"), import("@/lib/client/cache")]);
    return { ...outbox, ...cache };
  };
  const series = { tmdbId: 202, mediaType: "tv" as const, name: "Northern Lights" };
  const ticks = (...episodes: number[]) => ({ type: "episodes" as const, season: 1, episodes, watched: true });
  const saved = async (tmdbId = 202) => (await (await items()).findOne({ userId, tmdbId }))!;
  const watched = async () => (await saved()).watchedEpisodes;

  beforeAll(async () => {
    useTestDatabase();
    await ensureIndexes();
  });
  afterAll(removeTestDatabase);

  beforeEach(async () => {
    await forgetTmdb();
    const added = await newViewer();
    userId = added.userId;
    viewer = userId.toHexString();
    cookieJar.set("wt_session", { value: added.cookie });
    await knowSeries({ 1: 12 });
    await knowSeason(1, 1, 12);

    storage = new Map();
    vi.stubGlobal("localStorage", {
      get length() {
        return storage.size;
      },
      key: (index: number) => [...storage.keys()][index] ?? null,
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    requests = [];
    beforeEachCall = () => {};
    vi.stubGlobal("fetch", async (address: string, { method = "GET", body }: RequestInit = {}) => {
      const url = new URL(address, "http://localhost");
      const call = `${method} ${url.pathname}`;
      requests.push(call);
      await beforeEachCall(call);
      const handler = (ROUTES[url.pathname] as Route | undefined)?.[method];
      if (!handler) throw new Error(`No such call: ${call}`);
      return handler(new NextRequest(url, { method, body: body as string }));
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves quick presses, and only the last one of each episode counts", async () => {
    await follow(userId);
    const page = await openPage();

    for (const number of [1, 2, 3]) page.press(viewer, series, ticks(number));
    page.press(viewer, series, { ...ticks(2), watched: false });
    await vi.waitFor(() => expect(page.getWaiting(viewer)).toHaveLength(0));

    expect(await watched()).toEqual([{ season: 1, ranges: [[1, 1], [3, 3]] }]);
    expect(page.getSaveProblem()).toBeNull();
  });

  it("does not lose a press when the page is reloaded before the server has it", async () => {
    await follow(userId);
    const page = await openPage();
    beforeEachCall = () => new Promise(() => {});
    page.press(viewer, series, ticks(1, 2));
    await vi.waitFor(() => expect(requests).toHaveLength(1));

    beforeEachCall = () => {};
    const reloaded = await openPage();
    expect(reloaded.getWaiting(viewer)).toHaveLength(1);
    reloaded.sendWaiting(viewer);
    await vi.waitFor(() => expect(reloaded.getWaiting(viewer)).toHaveLength(0));

    expect(await watched()).toEqual([{ season: 1, ranges: [[1, 2]] }]);
  });

  it("does not undo a press that the server had before the reload", async () => {
    await follow(userId, { watchedEpisodes: [{ season: 1, ranges: [[1, 2]] }] });
    const page = await openPage();
    beforeEachCall = () => new Promise(() => {});
    page.press(viewer, series, ticks(1, 2));

    beforeEachCall = () => {};
    const reloaded = await openPage();
    reloaded.sendWaiting(viewer);
    await vi.waitFor(() => expect(reloaded.getWaiting(viewer)).toHaveLength(0));

    expect(await watched()).toEqual([{ season: 1, ranges: [[1, 2]] }]);
  });

  it("finishes a series with the last episode, and Home then offers nothing more of it", async () => {
    await follow(userId, { watchedEpisodes: [{ season: 1, ranges: [[1, 11]] }] });
    const page = await openPage();
    const before = await page.loadCached<HomeSummary>(viewer, page.HOME_URL);
    expect(before!.nowShowing[0].episodes.map((e) => e.episode)).toEqual([12]);

    page.press(viewer, series, ticks(12));
    await vi.waitFor(() => expect(page.getWaiting(viewer)).toHaveLength(0));

    expect((await saved()).status).toBe("watched");
    expect(await page.loadCached<HomeSummary>(viewer, page.HOME_URL)).toMatchObject({
      nowShowing: [],
      counts: { currently_watching: 0, watched: 1 },
    });
  });

  it("puts an episode that does not exist back, and says so", async () => {
    await follow(userId, { watchedEpisodes: [{ season: 1, ranges: [[1, 12]] }], status: "watched" });
    const page = await openPage();
    page.press(viewer, series, ticks(13));
    await vi.waitFor(() => expect(page.getWaiting(viewer)).toHaveLength(0));

    expect(page.getSaveProblem()).toContain("Season 1, episode 13 does not exist.");
    expect(await watched()).toEqual([{ season: 1, ranges: [[1, 12]] }]);
  });

  it("adds a title first when its first press is a mark", async () => {
    const page = await openPage();
    const info = { title: "Copper Tide", posterPath: null, yearRange: "1990" };
    const film = { tmdbId: 101, mediaType: "movie" as const, name: "Copper Tide" };
    page.press(viewer, film, { type: "add", info, notify: false }, { type: "movie", watched: true });
    page.press(viewer, film, { type: "rating", rating: 8.5 });
    await vi.waitFor(() => expect(page.getWaiting(viewer)).toHaveLength(0));

    expect(requests.slice(0, 3)).toEqual([
      "POST /api/tracking",
      "PUT /api/tracking/movie",
      "POST /api/tracking/rating",
    ]);
    expect(await saved(101)).toMatchObject({ status: "watched", rating: 8.5 });
  });
});
