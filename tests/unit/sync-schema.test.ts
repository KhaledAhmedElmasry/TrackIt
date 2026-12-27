import { describe, it, expect } from "vitest";
import { syncSchema } from "@/lib/validations/sync.schema";

const movie = (video: object = {}, title: object = {}) => ({
  tmdbId: 101,
  mediaType: "movie",
  title: "Copper Tide",
  posterPath: null,
  yearRange: "1990",
  videos: [{ at: 1798400100, watched: true, ...video }],
  ...title,
});
const series = (videos: object[]) => ({ ...movie(), mediaType: "tv", title: "Northern Lights", videos });
const episodes = (count: number) => Array.from({ length: count }, (_, i) => ({ season: 1, episode: i + 1, at: 1, watched: true }));
const accepts = (...changes: object[]) => syncSchema.safeParse({ changes }).success;

describe("syncSchema", () => {
  it("takes the example of the agreement", () => {
    expect(
      accepts(
        series([
          { season: 1, episode: 6, at: 1798400100, watched: true, position: null },
          { season: 1, episode: 7, at: 1798400200, position: { seconds: 61, length: 2700 } },
          { season: 0, episode: 1, at: 1798400200, watched: false },
        ])
      )
    ).toBe(true);
  });

  it("takes a title with no poster and no year", () => {
    expect(accepts(movie({}, { posterPath: undefined, yearRange: undefined }))).toBe(true);
  });

  it("wants no episode for a movie, and one for a series", () => {
    expect(accepts(movie())).toBe(true);
    expect(accepts(movie({ season: 1, episode: 1 }))).toBe(false);
    expect(accepts(series([{ at: 1, watched: true }]))).toBe(false);
    expect(accepts(series([{ season: 1, at: 1, watched: true }]))).toBe(false);
  });

  it("takes one video for a movie", () => {
    expect(accepts(movie({}, { videos: [{ at: 1, watched: true }, { at: 2, watched: false }] }))).toBe(false);
  });

  it.each([
    { position: { seconds: -1, length: 100 } },
    { position: { seconds: 1, length: 0 } },
    { position: { seconds: 1.5, length: 100 } },
    { watched: "yes" },
    { at: -5 },
  ])("refuses %j", (video) => {
    expect(accepts(movie(video))).toBe(false);
  });

  it("takes 100 titles and 2,000 videos, and no more", () => {
    const titles = (count: number) => Array.from({ length: count }, (_, i) => movie({}, { tmdbId: i + 1 }));
    expect(accepts(...titles(100))).toBe(true);
    expect(accepts(...titles(101))).toBe(false);
    expect(accepts(series(episodes(1000)), series(episodes(1000)))).toBe(true);
    expect(accepts(series(episodes(1000)), series(episodes(1001)))).toBe(false);
  });
});
