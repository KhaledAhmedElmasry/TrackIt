import { describe, expect, it } from "vitest";
import { checkNewEpisode, newsMessage } from "@/lib/utils/new-episode";
import type { SeasonWatchRange, StatusOverride, WatchStatus } from "@/lib/models/types";

const TODAY = "2026-12-29";

interface Title {
  added?: string;
  status?: WatchStatus;
  override?: StatusOverride;
  seen?: [season: number, episode: number] | null;
  watched?: SeasonWatchRange[];
}

/** A followed series that was added on 1 December, and has not been checked before. */
const title = ({ added = "2026-12-01", status = "currently_watching", override = null, seen = null, watched = [] }: Title) => ({
  createdAt: new Date(`${added}T12:00:00Z`),
  status,
  override,
  lastSeenAiredEpisode: seen && { seasonNumber: seen[0], episodeNumber: seen[1] },
  watchedEpisodes: watched,
});
const aired = (airDate: string, seasonNumber = 2, episodeNumber = 5) => ({ airDate, seasonNumber, episodeNumber });

const check = (series: Title, episode: ReturnType<typeof aired>) => checkNewEpisode(title(series), episode, TODAY);

const QUIET = { isNews: false, startsAgain: false };
const NEWS = { isNews: true, startsAgain: false };

describe("Whether an episode is news", () => {
  describe("the first time a series is checked", () => {
    it("is quiet about an episode from before the series was added", () => {
      expect(check({}, aired("2024-05-10"))).toEqual(QUIET);
      expect(check({}, aired("2026-11-30"))).toEqual(QUIET);
    });

    it("leaves a finished series where it is", () => {
      expect(check({ status: "watched" }, aired("2024-05-10"))).toEqual(QUIET);
      expect(check({ status: "watched", watched: [{ season: 2, ranges: [[1, 5]] }] }, aired(TODAY))).toEqual(QUIET);
    });

    it("tells about an episode that aired since then", () => {
      expect(check({}, aired("2026-12-28"))).toEqual(NEWS);
      expect(check({ added: TODAY }, aired(TODAY))).toEqual(NEWS);
    });

    it("does not call an episode of weeks ago new", () => {
      expect(check({}, aired("2026-12-22"))).toEqual(NEWS);
      expect(check({}, aired("2026-12-21"))).toEqual(QUIET);
    });
  });

  describe("after that", () => {
    it("tells about a later episode or season, also when the check did not run for a while", () => {
      expect(check({ seen: [2, 4] }, aired("2026-12-28"))).toEqual(NEWS);
      expect(check({ seen: [1, 9] }, aired("2026-12-05", 2, 1))).toEqual(NEWS);
    });

    it("is quiet about the same or an earlier one", () => {
      expect(check({ seen: [2, 5] }, aired("2026-12-28"))).toEqual(QUIET);
      expect(check({ seen: [3, 1] }, aired("2026-12-28"))).toEqual(QUIET);
    });
  });

  it("is quiet about an episode that was already watched", () => {
    expect(check({ seen: [2, 4], watched: [{ season: 2, ranges: [[1, 5]] }] }, aired("2026-12-28"))).toEqual(QUIET);
  });

  it("is quiet about a series that was dropped or put on hold", () => {
    expect(check({ seen: [2, 4], override: "dropped" }, aired("2026-12-28"))).toEqual(QUIET);
    expect(check({ seen: [2, 4], override: "on_hold" }, aired("2026-12-28"))).toEqual(QUIET);
  });

  it("is quiet about a special", () => {
    expect(check({}, aired("2026-12-28", 0, 3))).toEqual(QUIET);
  });

  it("puts a finished series back under Watching when it goes on", () => {
    const watched: SeasonWatchRange[] = [{ season: 2, ranges: [[1, 4]] }];
    expect(check({ status: "watched", seen: [2, 4], watched }, aired("2026-12-28"))).toEqual({
      isNews: true,
      startsAgain: true,
    });
    // Too old for a notification, but there is still something to watch
    expect(check({ status: "watched", watched }, aired("2026-12-10"))).toEqual({ isNews: false, startsAgain: true });
  });
});

describe("What a notification says", () => {
  const latest = { seasonNumber: 2, episodeNumber: 5, name: "Quiet Water" };

  it.each([
    ["one episode", { seasonNumber: 2, episodeNumber: 4 }, 'Season 2, Episode 5 "Quiet Water" is now available.'],
    ["the first time", null, 'Season 2, Episode 5 "Quiet Water" is now available.'],
    ["what came while nobody looked", { seasonNumber: 2, episodeNumber: 2 }, "Season 2, Episodes 3 to 5 are now available."],
    ["a new season that came at once", { seasonNumber: 1, episodeNumber: 10 }, "Season 2, Episodes 1 to 5 are now available."],
  ])("names %s", (_, seen, message) => {
    expect(newsMessage(latest, seen)).toBe(message);
  });

  it("does without the name of an episode", () => {
    expect(newsMessage({ ...latest, name: "" }, null)).toBe("Season 2, Episode 5 is now available.");
  });
});
