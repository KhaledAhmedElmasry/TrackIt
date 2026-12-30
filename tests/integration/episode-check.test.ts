// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { GET as openNotifications } from "@/app/api/notifications/route";
import { GET as syncForgaya } from "@/app/api/sync/route";
import { GET as openHome } from "@/app/api/tracking/home/route";
import { getDb } from "@/lib/db/mongodb";
import { KeyService } from "@/lib/services/key.service";
import type { TrackedItemDocument } from "@/lib/models/types";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { follow, isoDay, items, newViewer } from "./site";

const cookieJar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => cookieJar.get(name),
    set: (name: string, value: string) => cookieJar.set(name, { value }),
  }),
}));
/** What the site does once its answer is on its way. */
const later = vi.hoisted(() => [] as Array<() => Promise<void>>);
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (job: () => Promise<void>) => void later.push(job),
}));

const HOUR = 60 * 60 * 1000;
const SEEN = { lastSeenAiredEpisode: { seasonNumber: 2, episodeNumber: 7 } };

describe.skipIf(!hasTestDatabase)("The check for new episodes when the viewer comes by", () => {
  let userId: ObjectId;
  const tmdb = vi.fn();
  const users = async () => (await getDb()).collection("users");
  const told = async (id = userId) =>
    (await getDb()).collection("notifications").find({ userId: id }).map(({ title }) => title).toArray();
  const answered = async () => {
    await Promise.all(later.splice(0).map((job) => job()));
  };
  const signIn = async () => {
    const viewer = await newViewer();
    await KeyService.saveKey(viewer.userId, "tmdb", "a-made-up-tmdb-key");
    cookieJar.set("wt_session", { value: viewer.cookie });
    return viewer.userId;
  };

  beforeAll(() => {
    useTestDatabase();
    process.env.MASTER_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      tmdb(String(url));
      const id = Number(/\/tv\/(\d+)\?/.exec(String(url))?.[1]);
      const last_episode_to_air = { air_date: isoDay(0), season_number: 2, episode_number: 8, name: "Homeward" };
      return Response.json({ id, name: `Series ${id}`, status: "Returning Series", last_episode_to_air });
    });
  });
  afterAll(removeTestDatabase);
  beforeEach(async () => {
    await (await getDb()).collection("metadata_cache").deleteMany({});
    later.length = 0;
    tmdb.mockClear();
    userId = await signIn();
  });

  it.each([
    ["Home", () => openHome()],
    ["the notifications", () => openNotifications(new NextRequest("http://localhost/api/notifications"))],
    ["Forgaya", () => syncForgaya()],
  ])("finds a new episode when the viewer opens %s", async (_, open) => {
    await follow(userId, SEEN as Partial<TrackedItemDocument>);
    expect((await open()).status).toBe(200);
    // The answer did not wait for it
    expect(await told()).toEqual([]);
    await answered();
    expect(await told()).toEqual(["New Episode: Northern Lights"]);
  });

  it("looks again only after six hours, and never tells twice", async () => {
    await follow(userId, SEEN as Partial<TrackedItemDocument>);
    await Promise.all([openHome(), syncForgaya()]);
    expect(later).toHaveLength(2);
    await answered();
    const asked = tmdb.mock.calls.length;

    await openHome();
    expect(later).toHaveLength(0);
    expect(tmdb.mock.calls.length).toBe(asked);

    await (await users()).updateOne({ _id: userId }, { $set: { episodesCheckedAt: new Date(Date.now() - 6 * HOUR - 1) } });
    await openHome();
    await answered();
    expect(await told()).toHaveLength(1);
  });

  it("asks TMDB again, though an older answer is kept", async () => {
    await (await getDb()).collection("metadata_cache").insertOne({
      cacheKey: "tmdb:detail:tv:202",
      data: { title: "Northern Lights", lastEpisodeToAir: { airDate: isoDay(-7), seasonNumber: 2, episodeNumber: 7 } },
      expiresAt: new Date(Date.now() + HOUR),
    });
    await follow(userId, SEEN as Partial<TrackedItemDocument>);
    await openHome();
    await answered();
    expect(await told()).toHaveLength(1);
  });

  it("leaves other accounts alone", async () => {
    await follow(userId, SEEN as Partial<TrackedItemDocument>);
    const other = userId;
    userId = await signIn();
    await openHome();
    await answered();
    expect(await told(other)).toEqual([]);
    expect((await (await items()).findOne({ userId: other }))!.lastSeenAiredEpisode).toMatchObject({ episodeNumber: 7 });
  });

  it("does nothing without a TMDB key, and tries again next time", async () => {
    await follow(userId, SEEN as Partial<TrackedItemDocument>);
    await (await users()).updateOne({ _id: userId }, { $unset: { keys: "" } });
    await openHome();
    await answered();
    expect(await told()).toEqual([]);
    expect((await (await users()).findOne({ _id: userId }))!.episodesCheckedAt).toBeUndefined();
  });
});
