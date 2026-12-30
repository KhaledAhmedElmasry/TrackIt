// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { GET } from "@/app/api/cron/backup/route";
import { openBackup, packBackup, restoreBackup } from "@/lib/backup/backup-file";
import { getDb } from "@/lib/db/mongodb";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";

const store = vi.hoisted(() => ({ put: vi.fn(), list: vi.fn() }));
vi.mock("@vercel/blob", () => store);
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

const KEY = "ab".repeat(32);
const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!hasTestDatabase)("The weekly backup", () => {
  const userId = new ObjectId();
  const user = { _id: userId, email: "viewer@example.com", createdAt: new Date("2026-03-01T10:00:00.123Z") };
  const item = { _id: new ObjectId(), userId, tmdbId: 202, mediaType: "tv", rating: 8.5, override: null };
  const news = { _id: new ObjectId(), userId, title: "Northern Lights", read: false };
  const all = async (name: string) => (await getDb()).collection(name).find().toArray();
  const empty = async () => {
    const db = await getDb();
    for (const { name } of await db.listCollections().toArray()) await db.dropCollection(name);
  };

  beforeAll(useTestDatabase);
  afterAll(removeTestDatabase);
  beforeEach(async () => {
    await empty();
    const db = await getDb();
    await db.collection("users").insertOne(user);
    await db.collection("tracked_items").insertOne(item);
    await db.collection("notifications").insertOne(news);
    await db.collection("sessions").insertOne({ userId, sessionTokenHash: "a-sign-in" });
  });

  describe("the file", () => {
    it("brings everything back as it was, with the indexes", async () => {
      const file = await packBackup(await getDb(), KEY);
      await empty();
      const counts = await restoreBackup(await getDb(), openBackup(file, KEY));

      expect(counts).toEqual({ users: 1, tracked_items: 1, notifications: 1 });
      expect(await all("users")).toEqual([user]);
      expect(await all("tracked_items")).toEqual([item]);
      expect(await all("notifications")).toEqual([news]);
      const indexes = await (await getDb()).collection("users").indexes();
      expect(indexes).toContainEqual(expect.objectContaining({ key: { email: 1 }, unique: true }));
    });

    it("can not be read without the key, and holds no sign-ins", async () => {
      const file = await packBackup(await getDb(), KEY);
      expect(file.includes("viewer@example.com")).toBe(false);
      expect(Object.keys(openBackup(file, KEY))).toEqual(["users", "tracked_items", "notifications"]);
      expect(() => openBackup(file, "cd".repeat(32))).toThrow(/key/);
    });

    it("is refused when it is damaged, cut short or something else", async () => {
      const file = await packBackup(await getDb(), KEY);
      const damaged = Buffer.from(file);
      damaged[40] ^= 1;
      expect(() => openBackup(damaged, KEY)).toThrow();
      expect(() => openBackup(file.subarray(0, -5), KEY)).toThrow();
      expect(() => openBackup(Buffer.from("a picture"), KEY)).toThrow(/not a backup/);
    });

    it("never replaces accounts unless it is asked to", async () => {
      const contents = openBackup(await packBackup(await getDb(), KEY), KEY);
      const db = await getDb();
      await db.collection("users").insertOne({ email: "later@example.com" });
      await expect(restoreBackup(db, contents)).rejects.toThrow(/--replace/);
      expect(await all("users")).toHaveLength(2);

      await restoreBackup(db, contents, { replace: true });
      expect(await all("users")).toEqual([user]);
      expect(await db.listCollections({ name: /^restore_/ }).toArray()).toEqual([]);
    });
  });

  describe("GET /api/cron/backup", () => {
    const run = (query = "", secret = process.env.CRON_SECRET) =>
      GET(new NextRequest(`http://localhost/api/cron/backup${query}`, { headers: { authorization: `Bearer ${secret}` } }));
    const savedDaysAgo = (...days: number[]) =>
      store.list.mockResolvedValue({
        blobs: days.map((ago) => ({ uploadedAt: new Date(Date.now() - ago * DAY) })),
        hasMore: false,
      });

    beforeEach(() => {
      vi.stubEnv("CRON_SECRET", "a secret of this test");
      vi.stubEnv("BLOB_STORE_ID", "store_test");
      vi.stubEnv("MASTER_ENCRYPTION_KEY", KEY);
      store.put.mockReset().mockResolvedValue({});
      store.list.mockReset();
      savedDaysAgo();
    });
    afterEach(() => void vi.unstubAllEnvs());

    it("is called every day by itself", () => {
      const { crons } = JSON.parse(readFileSync("vercel.json", "utf8"));
      expect(crons).toContainEqual({ path: "/api/cron/backup", schedule: "0 3 * * *" });
    });

    it("saves a private file that is deleted by itself after 90 days", async () => {
      const answer = await run();
      expect(answer.status).toBe(200);
      const [name, file, options] = store.put.mock.calls[0];
      expect(name).toMatch(/^backups\/trackema-\d{4}-\d\d-\d\d-\d{4}\.backup$/);
      expect(options).toMatchObject({ access: "private", ttlDays: 90 });
      expect(openBackup(file, KEY).users).toEqual([expect.objectContaining({ email: "viewer@example.com" })]);
      expect(JSON.stringify(await answer.json())).not.toContain("viewer@");
    });

    it("waits a week for the next one, and makes up for a day that failed", async () => {
      savedDaysAgo(20, 3);
      expect(await (await run()).json()).toMatchObject({ data: { saved: false } });
      expect(store.put).not.toHaveBeenCalled();

      savedDaysAgo(20, 7);
      await run();
      expect(store.put).toHaveBeenCalledTimes(1);
    });

    it("says so when the storage refuses it", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      store.put.mockRejectedValue(new Error("no room"));
      expect((await run()).status).toBe(500);
    });

    it("says so when there is no storage or no account in the database", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubEnv("BLOB_STORE_ID", "");
      expect((await run()).status).toBe(503);

      vi.stubEnv("BLOB_STORE_ID", "store_test");
      await empty();
      expect((await run()).status).toBe(500);
      expect(store.put).not.toHaveBeenCalled();
    });

    it("answers nobody without the secret", async () => {
      expect((await run("", "wrong")).status).toBe(401);
      expect(store.list).not.toHaveBeenCalled();
    });
  });
});
