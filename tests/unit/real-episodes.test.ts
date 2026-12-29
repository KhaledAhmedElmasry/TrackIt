import { describe, expect, it } from "vitest";
import { countRealEpisodes } from "@/lib/utils/real-episodes";
import { statusOf } from "@/lib/utils/progress";
import type { SeasonWatchRange } from "@/lib/models/types";

const watched = (...seasons: Array<[number, [number, number][]]>): SeasonWatchRange[] =>
  seasons.map(([season, ranges]) => ({ season, ranges }));
const twelve = [
  { seasonNumber: 0, episodeCount: 3 },
  { seasonNumber: 1, episodeCount: 12 },
];

describe("Counting only episodes that exist", () => {
  it.each([
    ["marks up to the last one", watched([1, [[1, 12]]]), 12],
    ["marks after the last one", watched([1, [[1, 15]]]), 12],
    ["a season that does not exist", watched([1, [[1, 12]]], [2, [[1, 2]]]), 12],
    ["specials", watched([0, [[1, 3]]], [1, [[1, 2]]]), 2],
    ["nothing", [], 0],
  ])("%s", (_name, marks, count) => {
    expect(countRealEpisodes(marks, twelve)).toBe(count);
  });

  it("counts a season whose numbers go on from the season before", () => {
    const seasons = [
      { seasonNumber: 1, episodeCount: 61 },
      { seasonNumber: 2, episodeCount: 16 },
    ];
    expect(countRealEpisodes(watched([2, [[62, 70]]]), seasons)).toBe(9);
  });

  it("does not take a mark that is not real for a skipped episode, once the list is known", () => {
    const listed = [{ seasonNumber: 1, episodeCount: 12, episodes: Array.from({ length: 12 }, (_, i) => i + 1) }];
    expect(countRealEpisodes(watched([1, [[1, 10], [13, 15]]]), listed)).toBe(10);
  });

  it.each([undefined, []])("counts every mark when the seasons are not known (%j)", (seasons) => {
    expect(countRealEpisodes(watched([1, [[1, 15]]]), seasons)).toBe(15);
  });
});

describe("The state of a series with marks for episodes that do not exist", () => {
  const status = (marks: SeasonWatchRange[]) =>
    statusOf("tv", { isMovieWatched: false, watchedEpisodes: marks, positions: [] }, 12, twelve);

  it("is watched once the real ones are", () => {
    expect(status(watched([1, [[1, 15]]]))).toBe("watched");
  });
  it("is not finished because of them", () => {
    expect(status(watched([1, [[1, 10]]], [2, [[1, 5]]]))).toBe("currently_watching");
  });
  it("was not started when there are only such marks", () => {
    expect(status(watched([2, [[1, 5]]]))).toBe("want_to_watch");
  });
});
