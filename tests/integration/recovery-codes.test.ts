// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { MongoNetworkError, ObjectId } from "mongodb";
import { POST as makeCodes } from "@/app/api/auth/recovery-codes/route";
import { POST as resetWithCode } from "@/app/api/auth/reset-with-recovery-code/route";
import { createSession } from "@/lib/auth/session";
import * as database from "@/lib/db/mongodb";
import { generateRecoveryCodes, hashPassword, verifyPassword } from "@/lib/security/crypto";
import type { UserDocument } from "@/lib/models/types";
import { hasTestDatabase, removeTestDatabase, useTestDatabase } from "./database";

const { getDb } = database;
const cookieJar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => cookieJar.get(name),
    set: (name: string, value: string) => cookieJar.set(name, { value }),
  }),
}));

const PASSWORD = "a-made-up-password-1";

describe.skipIf(!hasTestDatabase)("Recovery codes", () => {
  let userId: ObjectId;
  let email: string;
  let firstCodes: string[];

  const users = async () => (await getDb()).collection<UserDocument>("users");
  const user = async () => (await (await users()).findOne({ _id: userId }))!;

  const post = async (handler: typeof makeCodes, body: string) => {
    const response = await handler(new NextRequest("http://localhost/api/auth", { method: "POST", body }));
    return { status: response.status, headers: response.headers, ...(await response.json()) };
  };
  const ask = (password: unknown = PASSWORD) => post(makeCodes, JSON.stringify({ password }));
  const useCode = async (recoveryCode: string, newPassword = "another-password-2") =>
    (await post(resetWithCode, JSON.stringify({ email, recoveryCode, newPassword }))).status;

  beforeAll(useTestDatabase);
  afterAll(removeTestDatabase);

  beforeEach(async () => {
    vi.restoreAllMocks();
    await (await getDb()).collection("rate_limits").deleteMany({});
    userId = new ObjectId();
    email = `${userId}@example.com`;
    const { plainCodes, hashedCodes } = generateRecoveryCodes(10);
    firstCodes = plainCodes;
    await (await users()).insertOne({
      _id: userId,
      email,
      isVerified: true,
      passwordHash: await hashPassword(PASSWORD),
      recoveryCodes: hashedCodes,
      ntfyTopic: "topic",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    cookieJar.set("wt_session", { value: await createSession(userId) });
  });

  describe("making new ones", () => {
    it("gives ten new codes, and only their hashes are saved", async () => {
      const { status, headers, data } = await ask();

      expect(status).toBe(200);
      expect(headers.get("cache-control")).toBe("no-store");
      expect(new Set(data.recoveryCodes).size).toBe(10);
      expect(data.recoveryCodes[0]).toMatch(/^[2-9A-Z]{4}(-[2-9A-Z]{4}){2}$/);
      const saved = await user();
      expect(saved.recoveryCodes).toHaveLength(10);
      expect(saved.recoveryCodes.every(({ used }) => !used)).toBe(true);
      expect(JSON.stringify(saved)).not.toContain(data.recoveryCodes[0].replaceAll("-", ""));
    });

    it("ends the old codes, and a new one works", async () => {
      const { data } = await ask();

      expect(await useCode(firstCodes[0])).toBe(401);
      expect(await useCode(data.recoveryCodes[0])).toBe(200);
      expect(await verifyPassword("another-password-2", (await user()).passwordHash)).toBe(true);
    });

    it("needs the right password, and says so without ending the sign-in", async () => {
      const { status, error } = await ask("not-the-password");

      expect({ status, code: error.code }).toEqual({ status: 403, code: "WRONG_PASSWORD" });
      expect(await useCode(firstCodes[0])).toBe(200);
    });

    it("stops after five wrong passwords, also for the right one", async () => {
      for (let i = 0; i < 5; i++) await ask("not-the-password");

      expect(await ask()).toMatchObject({ status: 429, error: { code: "RATE_LIMIT_EXCEEDED" } });
      expect(await useCode(firstCodes[0])).toBe(200);
    });

    it("needs a sign-in", async () => {
      cookieJar.clear();
      expect(await ask()).toMatchObject({ status: 401, error: { code: "UNAUTHORIZED" } });
    });

    it.each(["", "not json", "{}", '{"password":""}', '{"password":{"$ne":""}}'])(
      "refuses the body %j",
      async (body) => {
        expect(await post(makeCodes, body)).toMatchObject({ status: 400, error: { code: "VALIDATION_ERROR" } });
      }
    );

    it("says when the database can not be reached", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(database, "getDb").mockRejectedValue(new MongoNetworkError("no connection"));
      expect(await ask()).toMatchObject({ status: 503, error: { code: "SERVICE_UNAVAILABLE" } });
    });
  });

  it("each code works only once", async () => {
    expect(await useCode(firstCodes[0])).toBe(200);
    expect(await useCode(firstCodes[0], "a-third-password-3")).toBe(401);
    expect(await verifyPassword("another-password-2", (await user()).passwordHash)).toBe(true);
    expect(await useCode(firstCodes[1])).toBe(200);
  });
});
