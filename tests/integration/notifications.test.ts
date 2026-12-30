// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { DELETE, GET, POST } from "@/app/api/notifications/route";
import { GET as readAccount, POST as sendChanges } from "@/app/api/sync/route";
import { POST as pressSwitch } from "@/app/api/tracking/notify/route";
import { getDb } from "@/lib/db/mongodb";
import { NotificationService } from "@/lib/services/notification.service";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { follow, items, knowSeries, newViewer } from "./site";

const cookieJar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => cookieJar.get(name),
    set: (name: string, value: string) => cookieJar.set(name, { value }),
  }),
}));

const ask = async (route: (req: NextRequest) => Promise<Response>, method: string, body?: object) => {
  const response = await route(
    new NextRequest("http://localhost/api", { method, ...(body && { body: JSON.stringify(body) }) })
  );
  return { status: response.status, ...(await response.json()) };
};
const list = () => ask(GET, "GET");
const send = (change: object) =>
  ask(sendChanges, "POST", { changes: [{ tmdbId: 202, mediaType: "tv", title: "Northern Lights", videos: [], ...change }] });
const account = async () => (await (await readAccount()).json()).data;

describe.skipIf(!hasTestDatabase)("The notifications that Forgaya and the website share", () => {
  let userId: ObjectId;
  const saved = async () => (await items()).findOne({ userId, tmdbId: 202 });

  beforeAll(useTestDatabase);
  afterAll(removeTestDatabase);
  beforeEach(async () => {
    const viewer = await newViewer();
    userId = viewer.userId;
    cookieJar.set("wt_session", { value: viewer.cookie });
  });

  describe("the switch of a series", () => {
    it("is the same one in both", async () => {
      await follow(userId);
      expect(await account()).toMatchObject({ canNotify: true, items: [{ tmdbId: 202, notify: true }] });

      expect(await send({ notify: false })).toMatchObject({ status: 200, data: { items: [{ notify: false }] } });
      expect((await saved())!.notify).toBe(false);

      await ask(pressSwitch, "POST", { tmdbId: 202, mediaType: "tv", notify: true });
      expect((await account()).items[0].notify).toBe(true);
    });

    it("changes nothing else, and nothing the second time", async () => {
      await follow(userId, { watchedEpisodes: [{ season: 1, ranges: [[1, 3]] }], rating: 8 });
      const before = (await saved())!;
      await send({ notify: false });
      const after = (await saved())!;
      expect(after).toEqual({ ...before, notify: false, updatedAt: after.updatedAt });
      await send({ notify: false });
      expect(await saved()).toEqual(after);
    });

    it("stays off when a series is started with it off", async () => {
      await knowSeries({ 1: 10 });
      const videos = [{ season: 1, episode: 1, at: 1000, watched: true }];
      await send({ notify: false, videos });
      expect((await saved())!.notify).toBe(false);
    });

    it("goes on by itself with the first episode, as before", async () => {
      await knowSeries({ 1: 10 });
      await send({ videos: [{ season: 1, episode: 1, at: 1000, watched: true }] });
      expect((await saved())!.notify).toBe(true);
    });

    it("adds no title that is not in the account", async () => {
      expect(await send({ notify: true })).toMatchObject({ status: 200, data: { items: [] } });
      expect(await saved()).toBeNull();
    });

    it("is not for movies, and a title without anything to change is refused", async () => {
      expect((await send({ mediaType: "movie", notify: true, videos: [{ at: 1000 }] })).status).toBe(400);
      expect((await send({})).status).toBe(400);
    });
  });

  describe("the list", () => {
    const tell = (more: object = {}) =>
      NotificationService.createInAppNotification({
        userId,
        title: "New Episode: Northern Lights",
        message: "Season 2, Episode 1 is now available.",
        link: "/title/tv/202",
        ...more,
      });

    it("says which title and episode it is about, also for older ones", async () => {
      await (await getDb())
        .collection("notifications")
        .insertOne({ userId, title: "Old", link: "/title/tv/303", read: true, createdAt: new Date(1000) });
      await tell({ episode: { tmdbId: 202, seasonNumber: 2, episodeNumber: 1, episodeName: "Quiet Water" } });
      const { data } = await list();
      expect(data.unreadCount).toBe(1);
      expect(data.notifications).toMatchObject([
        { tmdbId: 202, seasonNumber: 2, episodeNumber: 1, episodeName: "Quiet Water", read: false },
        { tmdbId: 303, title: "Old", read: true },
      ]);
    });

    it("is read and deleted for both, and only for this account", async () => {
      const one = String((await tell())._id);
      const two = String((await tell())._id);
      const other = await newViewer();
      const theirs = await NotificationService.createInAppNotification({ userId: other.userId, title: "Theirs", message: "" });

      expect((await ask(POST, "POST", { id: one })).status).toBe(200);
      expect((await list()).data.unreadCount).toBe(1);
      expect((await ask(DELETE, "DELETE", { ids: [two, String(theirs._id)] })).data.deletedCount).toBe(1);
      expect((await list()).data.notifications.map(({ _id }: { _id: string }) => _id)).toEqual([one]);
      expect((await ask(DELETE, "DELETE", { ids: [two] })).status).toBe(200);
      expect(await NotificationService.getUnreadCount(other.userId)).toBe(1);
    });

    it("tells a sign-in that ended from an empty list", async () => {
      cookieJar.clear();
      for (const answer of [await list(), await ask(POST, "POST", {}), await ask(DELETE, "DELETE", { all: true })]) {
        expect(answer).toMatchObject({ status: 401, error: { code: "UNAUTHORIZED" } });
      }
    });

    it("never reads everything because an id is wrong", async () => {
      await tell();
      expect(await ask(POST, "POST", { id: "nonsense" })).toMatchObject({ status: 400, error: { code: "VALIDATION_ERROR" } });
      expect((await list()).data.unreadCount).toBe(1);
    });
  });
});
