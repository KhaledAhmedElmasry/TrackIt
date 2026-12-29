import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TitleChange, TrackedTitle } from "@/lib/client/title-changes";
import type { HomeSummary } from "@/lib/services/tracking.service";

const ME = "viewer-1";
const series = { tmdbId: 202, mediaType: "tv" as const, name: "Northern Lights" };
const mark = (episode: number, watched = true): TitleChange => ({ type: "episodes", season: 1, episodes: [episode], watched });

/** One open tab: its own copy of the code, on the shared storage of the browser. */
async function openTab() {
  vi.resetModules();
  const cache = await import("@/lib/client/cache");
  const outbox = await import("@/lib/client/outbox");
  return { ...cache, ...outbox };
}

interface Call {
  method: string;
  url: string;
  body: { episodes?: Array<{ episodeNumber: number }>; watched?: boolean };
  keepalive?: boolean;
  answer: (status: number, body?: object) => void;
  fail: () => void;
}
let calls: Call[];

const itemWith = (...ranges: [number, number][]): TrackedTitle => ({
  tmdbId: 202,
  mediaType: "tv",
  status: "currently_watching",
  notify: true,
  minimalSnapshot: { title: "Northern Lights", posterPath: null },
  watchedEpisodes: ranges.length ? [{ season: 1, ranges }] : [],
});
const saved = (item: TrackedTitle | null) => ({ success: true, data: { item } });
const sentMarks = () =>
  calls.filter(({ method }) => method === "PUT").map(({ body }) => [body.watched, ...body.episodes!.map((e) => e.episodeNumber)]);
/** Lets everything that is ready happen, without the clock moving on. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (url: string, init: RequestInit = {}) =>
        new Promise((resolve, reject) =>
          calls.push({
            url,
            method: init.method ?? "GET",
            body: init.body ? JSON.parse(String(init.body)) : {},
            keepalive: init.keepalive,
            answer: (status, body = {}) => resolve(Response.json(body, { status })),
            fail: () => reject(new TypeError("no internet")),
          })
        )
    )
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Presses that wait to be saved", () => {
  it("are there at once, and gone once they are saved", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    expect(tab.getWaiting(ME)).toHaveLength(1);
    await settle();
    expect(calls[0]).toMatchObject({ method: "PUT", url: "/api/tracking/episode", keepalive: true });

    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();
    expect(tab.getWaiting(ME)).toEqual([]);
    expect(localStorage).toHaveLength(0);
  });

  it("go one after the other for one title, and quick ones together", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    await settle();
    tab.press(ME, series, mark(6));
    tab.press(ME, series, mark(7));
    await settle();
    expect(sentMarks()).toEqual([[true, 5]]);

    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();
    expect(sentMarks()).toEqual([[true, 5], [true, 6, 7]]);
  });

  it("do not wait for another title", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    tab.press(ME, { ...series, tmdbId: 303 }, mark(1));
    await settle();
    expect(calls).toHaveLength(2);
  });

  it("a press that is taken back while it waits sends only what is wanted in the end", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    await settle();
    tab.press(ME, series, mark(5, false));
    tab.press(ME, series, mark(5));
    tab.press(ME, series, mark(5, false));
    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();
    calls[1].answer(200, saved(itemWith([1, 4])));
    await settle();

    expect(sentMarks()).toEqual([[true, 5], [false, 5]]);
    expect(tab.getWaiting(ME)).toEqual([]);
  });

  it("only the last of several ratings is sent, but removing and adding again are both sent", async () => {
    const tab = await openTab();
    tab.press(ME, series, { type: "rating", rating: 7 }, { type: "rating", rating: 8 });
    await settle();
    expect(calls.map(({ body }) => body)).toMatchObject([{ rating: 8 }]);
    calls[0].answer(200, { success: true });
    await settle();

    const add: TitleChange = { type: "add", info: { title: "Northern Lights", posterPath: null, yearRange: "" }, notify: true };
    tab.press(ME, series, { type: "remove" }, add);
    await settle();
    calls[1].answer(200, { success: true });
    await settle();
    expect(calls.map(({ method }) => method)).toEqual(["POST", "DELETE", "POST"]);
  });

  it("are sent again after a reload in the middle", async () => {
    const before = await openTab();
    before.press(ME, series, mark(5));
    await settle();

    const reloaded = await openTab();
    expect(reloaded.getWaiting(ME)).toMatchObject([{ change: mark(5) }]);
    reloaded.sendWaiting(ME);
    await settle();
    expect(sentMarks()).toEqual([[true, 5], [true, 5]]);
  });

  it("work without any storage", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked");
    });
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    await settle();
    expect(tab.getWaiting(ME)).toHaveLength(1);
    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();
    expect(tab.getWaiting(ME)).toEqual([]);
  });

  it("belong to one account, and signing out ends them", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    await settle();
    expect(tab.getWaiting("viewer-2")).toEqual([]);

    tab.clearCache();
    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();
    expect(tab.getWaiting(ME)).toEqual([]);
    expect(localStorage).toHaveLength(0);
  });
});

describe("Signing out in the middle", () => {
  it("first lets what waits be saved, but not for long", async () => {
    const tab = await openTab();
    let isDone = false;
    const wait = async () => {
      isDone = false;
      await tab.finishWaiting(ME, 3000);
      isDone = true;
    };
    void wait();
    await settle();
    expect(isDone).toBe(true);

    tab.press(ME, series, mark(5));
    tab.press(ME, series, mark(6, false));
    void wait();
    await settle();
    expect(isDone).toBe(false);
    calls[0].answer(200, saved(itemWith([5, 5])));
    await settle();
    calls[1].answer(200, saved(itemWith([5, 5])));
    await settle();
    expect(isDone).toBe(true);

    tab.press(ME, series, mark(7));
    void wait();
    await vi.advanceTimersByTimeAsync(2900);
    expect(isDone).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(isDone).toBe(true);
  });

  it("sends nothing more, so nothing lands in the next account", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    tab.press(ME, series, { type: "rating", rating: 8 });
    await settle();
    calls[0].fail();
    tab.clearCache();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toHaveLength(1);
    expect(tab.getSaveProblem()).toBeNull();
  });

  it("also when there is no storage", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked");
    });
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    await settle();
    calls[0].fail();
    tab.clearCache();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tab.getWaiting(ME)).toEqual([]);
    expect(calls).toHaveLength(1);
  });
});

describe("Presses that can not be saved", () => {
  it("are tried three times, then the mark goes back with a message", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    await settle();
    calls[0].fail();
    await vi.advanceTimersByTimeAsync(1000);
    calls[1].answer(503, {});
    await vi.advanceTimersByTimeAsync(3000);
    expect(tab.getWaiting(ME)).toHaveLength(1);
    calls[2].fail();
    await settle();

    expect(tab.getWaiting(ME)).toEqual([]);
    expect(tab.getSaveProblem()).toMatch(/“Northern Lights”.*went back.*connection/);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toHaveLength(3);

    tab.dismissSaveProblem();
    expect(tab.getSaveProblem()).toBeNull();
  });

  it("a wait can end well", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    await settle();
    calls[0].answer(429);
    await vi.advanceTimersByTimeAsync(1000);
    calls[1].answer(200, saved(itemWith([1, 5])));
    await settle();
    expect(tab.getSaveProblem()).toBeNull();
    expect(tab.getWaiting(ME)).toEqual([]);
  });

  it("a refused one is not tried again, and says why", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(13));
    tab.press(ME, series, { type: "rating", rating: 8 });
    await settle();
    calls[0].answer(400, { success: false, error: { code: "VALIDATION_ERROR", message: "This episode does not exist." } });
    await settle();

    expect(tab.getSaveProblem()).toContain("This episode does not exist.");
    expect(calls).toHaveLength(2);
    expect(tab.getWaiting(ME)).toMatchObject([{ change: { type: "rating" } }]);
  });

  it("never shows a server's own error text", async () => {
    const tab = await openTab();
    tab.press(ME, series, mark(5));
    for (const wait of [0, 1000, 3000]) {
      await vi.advanceTimersByTimeAsync(wait);
      calls.at(-1)!.answer(500, { success: false, error: "MongoServerError at cluster0" });
    }
    await settle();
    expect(tab.getSaveProblem()).not.toContain("Mongo");
  });

  it("when a title can not be added, nothing more is sent for it", async () => {
    const tab = await openTab();
    const add: TitleChange = { type: "add", info: { title: "Northern Lights", posterPath: null, yearRange: "" }, notify: true };
    tab.press(ME, series, add, mark(1));
    await settle();
    calls[0].answer(401, { success: false, error: "Authentication required" });
    await settle();
    expect(calls).toHaveLength(1);
    expect(tab.getWaiting(ME)).toEqual([]);
  });
});

describe("What the pages have saved", () => {
  const home: HomeSummary = {
    nowShowing: [
      {
        id: "a",
        tmdbId: 202,
        title: "Northern Lights",
        posterPath: null,
        backdropPath: null,
        episodes: [5, 6].map((episode) => ({ season: 1, episode, name: null, airDate: null, stillPath: null, isAired: true })),
        watchedCount: 4,
        totalEpisodes: 12,
      },
    ],
    upcoming: [],
    counts: { want_to_watch: 0, currently_watching: 1, watched: 0 },
  };

  it("holds the mark before it stops waiting, then Home is asked for again", async () => {
    const tab = await openTab();
    const titleKey = tab.cacheKey(ME, "/api/tmdb/title?id=202&type=tv");
    const homeKey = tab.cacheKey(ME, "/api/tracking/home?v=3");
    const libraryKey = tab.cacheKey(ME, "/api/tracking");
    tab.setCached(titleKey, { details: { title: "Northern Lights" }, tracked: itemWith([1, 4]) });
    tab.setCached(homeKey, home);
    tab.setCached(libraryKey, { items: [itemWith([1, 4])], counts: {} });

    const seen: boolean[] = [];
    tab.subscribeToCache(() => {
      const isWaiting = tab.getWaiting(ME).length > 0;
      const { tracked } = tab.getCached<{ tracked: TrackedTitle }>(titleKey)!;
      seen.push(isWaiting || tracked.watchedEpisodes[0].ranges[0][1] === 5);
    });
    tab.press(ME, series, mark(5));
    await settle();
    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();

    expect(seen.length).toBeGreaterThan(1);
    expect(seen.every(Boolean)).toBe(true);
    expect(tab.getCached<HomeSummary>(homeKey)!.nowShowing[0].episodes[0].episode).toBe(6);
    expect(tab.getCached(libraryKey)).toMatchObject({ items: [{ watchedEpisodes: [{ ranges: [[1, 5]] }] }] });
    expect(calls[1]).toMatchObject({ method: "GET", url: "/api/tracking/home?v=3" });
  });

  it("Home is not asked for while more presses wait", async () => {
    const tab = await openTab();
    tab.setCached(tab.cacheKey(ME, "/api/tracking/home?v=3"), home);
    tab.press(ME, series, mark(5));
    await settle();
    tab.press(ME, series, mark(6));
    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();
    expect(calls.map(({ method }) => method)).toEqual(["PUT", "PUT"]);
  });
});

describe("Two tabs", () => {
  /** The locks that a browser shares between its tabs. */
  const shareLocks = () => {
    const last = new Map<string, Promise<unknown>>();
    const request = (name: string, work: () => Promise<unknown>) => {
      const turn = (last.get(name) ?? Promise.resolve()).then(work);
      last.set(name, turn.catch(() => {}));
      return turn;
    };
    vi.stubGlobal("navigator", { ...navigator, onLine: true, locks: { request } });
  };

  it("send each press once, and keep both", async () => {
    shareLocks();
    const first = await openTab();
    const second = await openTab();
    first.press(ME, series, mark(5));
    second.press(ME, series, mark(6));
    second.sendWaiting(ME);
    first.sendWaiting(ME);
    await settle();
    expect(sentMarks()).toEqual([[true, 5]]);

    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();
    expect(sentMarks()).toEqual([[true, 5], [true, 6]]);
    calls[1].answer(200, saved(itemWith([1, 6])));
    await settle();

    expect(sentMarks()).toHaveLength(2);
    expect(Object.keys(localStorage).filter((key) => key.includes("waiting"))).toEqual([]);
  });

  it("one that hears that the other saved everything has nothing left to send", async () => {
    shareLocks();
    const first = await openTab();
    first.press(ME, series, mark(5));
    const second = await openTab();
    second.sendWaiting(ME);
    await settle();
    // The browser tells the other tab before it is its turn
    const remove = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, key: string) {
      remove.call(this, key);
      window.dispatchEvent(new StorageEvent("storage", { key }));
    });
    calls[0].answer(200, saved(itemWith([1, 5])));
    await settle();

    expect(second.getWaiting(ME)).toEqual([]);
    expect(sentMarks()).toEqual([[true, 5]]);
  });
});
