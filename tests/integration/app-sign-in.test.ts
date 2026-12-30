// @vitest-environment node
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { POST as allow } from "@/app/api/auth/app/allow/route";
import { POST as signIn } from "@/app/api/auth/app/session/route";
import { GET as sync } from "@/app/api/sync/route";
import { getDb } from "@/lib/db/mongodb";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";
import { newViewer } from "./site";

const cookieJar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => cookieJar.get(name),
    set: (name: string, value: string) => cookieJar.set(name, { value }),
  }),
}));

const VERIFIER = "a-made-up-verifier-that-is-long-enough-for-this-test";
const REDIRECT = "http://127.0.0.1:50123/signed-in";
const REQUEST = {
  response_type: "code",
  client_id: "forgaya",
  redirect_uri: REDIRECT,
  state: "a-made-up-state-1234",
  code_challenge: createHash("sha256").update(VERIFIER).digest("base64url"),
  code_challenge_method: "S256",
};

describe.skipIf(!hasTestDatabase)("Signing in to Forgaya through the website", () => {
  let userId: ObjectId;
  let browser: string;

  const post = async (route: typeof allow, body: object) => {
    const response = await route(new NextRequest("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
    return { status: response.status, ...(await response.json()) };
  };
  const press = (changes: object = {}) => post(allow, { ...REQUEST, ...changes });
  const newCode = async () => new URL((await press()).data.redirectTo).searchParams.get("code")!;
  const finish = (code: string, changes: object = {}) => {
    cookieJar.clear();
    return post(signIn, { code, codeVerifier: VERIFIER, redirectUri: REDIRECT, ...changes });
  };
  const waiting = async () => (await getDb()).collection("app_sign_ins");

  beforeAll(useTestDatabase);
  afterAll(removeTestDatabase);
  beforeEach(async () => {
    ({ userId, cookie: browser } = await newViewer());
    cookieJar.clear();
    cookieJar.set("wt_session", { value: browser });
  });

  it("gives Forgaya a sign-in of its own, which is in no address", async () => {
    const { status, data } = await press();
    expect(status).toBe(200);
    const back = new URL(data.redirectTo);
    expect(back.origin + back.pathname).toBe(REDIRECT);
    expect(back.searchParams.get("state")).toBe(REQUEST.state);
    const code = back.searchParams.get("code")!;

    const answer = await finish(code);
    expect(answer).toMatchObject({ status: 200, data: { user: { id: String(userId), isVerified: true } } });
    const app = cookieJar.get("wt_session")!.value;
    expect(app).not.toBe(browser);
    expect(data.redirectTo).not.toContain(app);
    expect((await sync()).status).toBe(200);
  });

  it("takes a code only once, also when two ask at the same time", async () => {
    const code = await newCode();
    const answers = await Promise.all([finish(code), finish(code)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 403]);
    expect(await finish(code)).toMatchObject({ status: 403, error: { code: "FORBIDDEN" } });
  });

  it.each([
    ["another program, which does not know the verifier", { codeVerifier: VERIFIER.replace("made", "fake") }],
    ["another port", { redirectUri: "http://127.0.0.1:50124/signed-in" }],
  ])("refuses the code from %s, and ends it", async (_, changes) => {
    const code = await newCode();
    expect((await finish(code, changes)).status).toBe(403);
    expect(cookieJar.has("wt_session")).toBe(false);
    expect((await finish(code)).status).toBe(403);
  });

  it("refuses a code after two minutes, and never keeps the code itself", async () => {
    const code = await newCode();
    const [kept] = await (await waiting()).find({ userId }).toArray();
    expect(JSON.stringify(kept)).not.toContain(code);
    expect(kept.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(120_000);
    await (await waiting()).updateOne({ _id: kept._id }, { $set: { expiresAt: new Date(Date.now() - 1) } });
    expect((await finish(code)).status).toBe(403);
  });

  it("needs somebody who is signed in", async () => {
    cookieJar.clear();
    expect(await press()).toMatchObject({ status: 401, error: { code: "UNAUTHORIZED" } });
  });

  it.each([
    ["another website", { redirect_uri: "https://somewhere.example/signed-in" }],
    ["a name that only starts like this computer", { redirect_uri: "http://127.0.0.1:50123.somewhere.example/signed-in" }],
    ["a name in front of another address", { redirect_uri: "http://127.0.0.1:50123@somewhere.example/signed-in" }],
    ["another page of this computer", { redirect_uri: "http://127.0.0.1:50123/other" }],
    ["a port that does not exist", { redirect_uri: "http://127.0.0.1:70000/signed-in" }],
    ["another app", { client_id: "somebody" }],
    ["a request without a real challenge", { code_challenge: "short" }],
    ["a challenge that is the verifier itself", { code_challenge_method: "plain" }],
    ["a request without a state", { state: undefined }],
  ])("never sends a code to %s", async (_, changes) => {
    const before = await (await waiting()).countDocuments();
    expect(await press(changes)).toMatchObject({ status: 400, error: { code: "VALIDATION_ERROR" } });
    expect(await (await waiting()).countDocuments()).toBe(before);
  });
});
