import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ComingSoonPage from "@/app/(main)/coming-soon/page";
import { clearCache } from "@/lib/client/cache";
import { HOME_URL } from "@/lib/client/outbox";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { pretendServer } from "./viewer";

const account = vi.hoisted(() => ({ user: null as object | null, isLoading: false }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));

const next = (tmdbId: number, title: string, airDate: string) => ({
  tmdbId,
  title,
  season: 2,
  episode: 6,
  airDate,
  backdropPath: `/wide${tmdbId}.jpg`,
});
let upcoming: HomeSummary["upcoming"];

beforeEach(() => {
  clearCache();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 29, 12) });
  account.user = { id: "viewer-1" };
  upcoming = [
    next(1, "The Last Ferry", "2026-12-29"),
    next(2, "Northern Lights", "2027-01-02"),
    next(3, "Paper Moons", "2027-01-05"),
    next(4, "Twelve Bells", "2027-03-01"),
  ];
  const counts = { want_to_watch: 0, currently_watching: 4, watched: 0 };
  pretendServer({ [HOME_URL]: () => ({ nowShowing: [], upcoming, counts }) });
});
afterEach(() => {
  cleanup();
  clearCache();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const open = () => act(async () => void render(<ComingSoonPage />));
const links = (part: string) =>
  within(screen.getByRole("region", { name: part }))
    .getAllByRole("link")
    .map((link) => [link.getAttribute("href"), link.textContent]);

describe("Coming soon", () => {
  it("has every episode with a date, in the order in which they come", async () => {
    await open();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Coming soon");
    expect(links("Today")).toEqual([["/title/tv/1", "The Last FerrySeason 2, episode 6"]]);
    expect(links("This week")).toEqual([["/title/tv/2", "Northern LightsSeason 2, episode 6Saturday"]]);
    expect(links("Later")).toEqual([
      ["/title/tv/3", "Paper MoonsSeason 2, episode 6Jan 5"],
      ["/title/tv/4", "Twelve BellsSeason 2, episode 6Mar 1"],
    ]);
  });

  it("leaves out the parts that have nothing", async () => {
    upcoming = upcoming.slice(3);
    await open();
    expect(screen.getAllByRole("region").map((part) => within(part).getByRole("heading").textContent)).toEqual([
      "Later",
    ]);
  });

  it("says what fills it when there are no dates", async () => {
    upcoming = [];
    await open();
    expect(screen.getByText("No new episodes have a date yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open My lists" })).toHaveAttribute("href", "/lists");
  });

  it("asks to sign in first", async () => {
    account.user = null;
    await open();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("says when it can not be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no internet")));
    await open();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the server");
  });
});
