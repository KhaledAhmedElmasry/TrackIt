import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (event: { request: object; respondWith: (answer: Promise<Response>) => void }) => void;

/** Runs public/sw.js with a pretend cache and network, and gives its answer to a request. */
describe("The service worker", () => {
  let kept: Response | undefined;
  let network: () => Promise<Response>;
  let answerTo: (method: string, path: string) => Promise<Response> | null;

  beforeEach(() => {
    kept = undefined;
    const handlers: Record<string, Handler> = {};
    const self = {
      addEventListener: (name: string, handler: Handler) => (handlers[name] = handler),
      location: { origin: "https://site.example" },
    };
    const caches = { match: async () => kept?.clone(), open: async () => ({ put: vi.fn() }) };
    new Function("self", "caches", "fetch", readFileSync("public/sw.js", "utf8"))(self, caches, () => network());

    answerTo = (method, path) => {
      let answer: Promise<Response> | null = null;
      const request = { method, url: self.location.origin + path, headers: new Headers(), mode: "cors" };
      handlers.fetch({ request, respondWith: (given) => (answer = given) });
      return answer;
    };
  });

  it("gives the network's answer as it is", async () => {
    network = async () => Response.json({ success: true, data: "new" });
    const answer = await answerTo("GET", "/api/tracking/home?v=2");
    expect(answer!.headers.get("X-Offline-Copy")).toBeNull();
    expect(await answer!.json()).toEqual({ success: true, data: "new" });
  });

  it("says so when it gives a kept answer without a network", async () => {
    kept = Response.json({ success: true, data: "old" });
    network = () => Promise.reject(new TypeError("no internet"));
    const answer = await answerTo("GET", "/api/tracking/home?v=2");
    expect(answer!.headers.get("X-Offline-Copy")).toBe("1");
    expect(await answer!.json()).toEqual({ success: true, data: "old" });
  });

  it("keeps nothing of signing in to Forgaya", () => {
    expect(answerTo("GET", "/connect?state=a-made-up-state")).toBeNull();
    expect(answerTo("GET", "/api/auth/app/allow")).toBeNull();
  });

  it.each(["PUT", "POST", "DELETE"])("leaves a %s alone", (method) => {
    expect(answerTo(method, "/api/tracking/episode")).toBeNull();
  });
});
