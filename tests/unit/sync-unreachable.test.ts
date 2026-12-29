// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MongoNetworkError } from "mongodb";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/sync/route";
import { getSessionContext } from "@/lib/auth/session";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "a".repeat(64) }) }) }));

describe("/api/sync while the database can not be reached", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("MONGODB_URI", "mongodb://localhost/");
    global._mongoClientPromise = Promise.reject(new MongoNetworkError("connection refused"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    global._mongoClientPromise = undefined;
  });

  it("answers 503 and never 401, so nobody is signed out", async () => {
    const post = new NextRequest("http://localhost/api/sync", { method: "POST", body: '{"changes":[]}' });
    for (const response of [await GET(), await POST(post)]) {
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ success: false, error: { code: "SERVICE_UNAVAILABLE" } });
    }
  });

  it("changes nothing for the other routes", async () => {
    expect(await getSessionContext()).toBeNull();
  });
});
