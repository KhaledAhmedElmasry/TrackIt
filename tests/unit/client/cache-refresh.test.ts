import { beforeEach, describe, expect, it, vi } from "vitest";
import { cacheKey, clearCache, getCached, loadCached, setCached } from "@/lib/client/cache";

/** A fetch whose answers come when the test says so. */
function answers() {
  const waiting: Array<(data: unknown) => void> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise((resolve) => waiting.push((data) => resolve(Response.json({ success: true, data })))))
  );
  return waiting;
}

const KEY = cacheKey("me", "/api/thing");

describe("Answers that come late", () => {
  beforeEach(() => clearCache());

  it("an older answer never replaces a newer one", async () => {
    const waiting = answers();
    const first = loadCached("me", "/api/thing");
    const second = loadCached("me", "/api/thing");

    waiting[1]("new");
    await second;
    waiting[0]("old");
    await first;

    expect(getCached(KEY)).toBe("new");
  });

  it("a newer answer replaces an older one", async () => {
    const waiting = answers();
    const first = loadCached("me", "/api/thing");
    const second = loadCached("me", "/api/thing");

    waiting[0]("old");
    await first;
    waiting[1]("new");
    await second;

    expect(getCached(KEY)).toBe("new");
  });

  it("an answer from before a change here is asked for again", async () => {
    const waiting = answers();
    const loading = loadCached("me", "/api/thing");
    setCached(KEY, "changed here");

    waiting[0]("from before the change");
    await vi.waitFor(() => expect(waiting).toHaveLength(2));
    expect(getCached(KEY)).toBe("changed here");

    waiting[1]("from after the change");
    await loading;
    expect(getCached(KEY)).toBe("from after the change");
  });

  it("an answer for someone who signed out is not kept", async () => {
    const waiting = answers();
    const loading = loadCached("me", "/api/thing");
    clearCache();
    waiting[0]("private");
    await loading;
    expect(getCached(KEY)).toBeNull();
  });

  it("what the service worker kept from before never replaces a copy that is here", async () => {
    const offline = (data: unknown) => () =>
      Promise.resolve(Response.json({ success: true, data }, { headers: { "X-Offline-Copy": "1" } }));
    vi.stubGlobal("fetch", vi.fn(offline("from yesterday")));
    expect(await loadCached("me", "/api/thing")).toBe("from yesterday");

    setCached(KEY, "from just now");
    await loadCached("me", "/api/thing");
    expect(getCached(KEY)).toBe("from just now");
  });

  it("another tab's change is seen", () => {
    setCached(KEY, "here");
    localStorage.setItem(`trackit:cache:${KEY}`, JSON.stringify("there"));
    window.dispatchEvent(new StorageEvent("storage", { key: `trackit:cache:${KEY}` }));
    expect(getCached(KEY)).toBe("there");
  });
});
