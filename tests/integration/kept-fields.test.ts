// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { GET as whoAmI } from "@/app/api/auth/me/route";
import { POST as signUp } from "@/app/api/auth/signup/route";
import { DELETE as deleteKey, GET as keySummary, POST as saveKey } from "@/app/api/keys/route";
import { GET as exportLibrary } from "@/app/api/user/export/route";
import { POST as importLibrary } from "@/app/api/user/import/route";
import { POST as rename } from "@/app/api/user/username/route";
import { createSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/mongodb";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";

const cookieJar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => cookieJar.get(name),
    set: (name: string, value: string) => cookieJar.set(name, { value }),
  }),
}));
// The email after signing up. No test may send one
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => {},
}));

const SAVED_KEY = { encrypted: "aa", iv: "bb", authTag: "cc", keyVersion: 1, lastFour: "0002" };
/** What an account can still hold from Picks and the phone alerts, which are gone. */
const KEPT = {
  ntfyTopic: "watchtrack-usr-0123456789abcdef",
  barkKey: "a-made-up-bark-key",
  recommendationsCache: { version: 2, items: [{ tmdbId: 101, title: "Copper Tide" }] },
};
const GONE = /ntfy|bark|gemini|recommendation/i;

describe.skipIf(!hasTestDatabase)("What accounts still hold from features that are gone", () => {
  let userId: ObjectId;

  const users = async () => (await getDb()).collection("users");
  const account = async () => (await (await users()).findOne({ _id: userId }))!;
  const call = async (handler: (request: NextRequest) => Promise<NextResponse>, body: object, method = "POST") => {
    const response = await handler(new NextRequest("http://localhost/api", { method, body: JSON.stringify(body) }));
    return { status: response.status, ...(await response.json()) };
  };
  const expectKept = async () =>
    expect(await account()).toMatchObject({ ...KEPT, keys: { gemini: SAVED_KEY, barkKey: "an-older-place" } });

  beforeAll(() => {
    useTestDatabase();
    process.env.MASTER_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
  });
  afterAll(removeTestDatabase);

  beforeEach(async () => {
    userId = new ObjectId();
    await (await users()).insertOne({
      _id: userId,
      email: `${userId}@example.com`,
      isVerified: true,
      createdAt: new Date(),
      keys: { gemini: SAVED_KEY, barkKey: "an-older-place" },
      ...KEPT,
    });
    cookieJar.set("wt_session", { value: await createSession(userId) });
  });

  it("is not changed by using the site, and is not sent to it", async () => {
    const before = await account();
    const { data } = await (await whoAmI()).json();

    expect(data.user).toMatchObject({ id: userId.toHexString(), hasTmdbKey: false });
    expect(JSON.stringify(data)).not.toMatch(GONE);
    expect(await account()).toEqual(before);
  });

  it("stays when the TMDB key is saved and deleted", async () => {
    expect(await call(saveKey, { keyType: "tmdb", key: "a-made-up-tmdb-key" })).toMatchObject({ status: 200 });
    expect((await (await keySummary()).json()).data).toEqual({
      tmdb: { configured: true, lastFour: "-key", updatedAt: expect.any(String) },
    });
    await expectKept();

    expect(await call(deleteKey, { keyType: "tmdb" }, "DELETE")).toMatchObject({ status: 200 });
    expect((await account()).keys.tmdb).toBeUndefined();
    await expectKept();
  });

  it("stays when the name changes", async () => {
    expect(await call(rename, { username: "Viewer" })).toMatchObject({ status: 200 });
    expect((await account()).username).toBe("Viewer");
    await expectKept();
  });

  it("refuses a Gemini key, and can not delete the one that is saved", async () => {
    const refused = { status: 400, error: { code: "VALIDATION_ERROR" } };
    expect(await call(saveKey, { keyType: "gemini", key: "a-new-made-up-key" })).toMatchObject(refused);
    expect(await call(deleteKey, { keyType: "gemini" }, "DELETE")).toMatchObject(refused);
    await expectKept();
  });

  it("is not in an export, and an export from before still imports", async () => {
    const file = await (await exportLibrary()).json();
    expect(file).toMatchObject({ version: 1, account: { email: `${userId}@example.com` }, library: [] });
    expect(JSON.stringify(file)).not.toMatch(GONE);

    const film = {
      tmdbId: 101,
      mediaType: "movie",
      status: "watched",
      rating: 8.5,
      minimalSnapshot: { tmdbId: 101, mediaType: "movie", title: "Copper Tide", posterPath: null, yearRange: "1990" },
    };
    const old = { ...file, account: { ...file.account, ntfyTopic: "another-topic", barkKey: null }, library: [film] };
    expect(await call(importLibrary, old)).toMatchObject({ status: 200, data: { createdCount: 1 } });
    await expectKept();
  });

  it("is not made for a new account", async () => {
    const email = `new-${userId}@example.com`;
    expect(await call(signUp, { email, password: "a-made-up-password-1" })).toMatchObject({ status: 201 });
    const added = await (await users()).findOne({ email });
    expect(Object.keys(added!).join()).not.toMatch(GONE);
  });
});
