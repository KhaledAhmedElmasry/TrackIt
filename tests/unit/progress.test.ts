import { describe, it, expect } from "vitest";
import { applyVideos, dropFinishedPlaces, mergePlaces, statusOf, type Progress } from "@/lib/utils/progress";

const nothing: Progress = { isMovieWatched: false, watchedEpisodes: [], positions: [] };
const place = (episode: number, at: number, season = 1) => ({ season, episode, seconds: 60, length: 2700, at });

describe("applyVideos", () => {
  it("marks an episode as watched, and marking it again changes nothing", () => {
    const once = applyVideos(nothing, [{ season: 1, episode: 6, at: 100, watched: true }]);
    expect(once.watchedEpisodes).toEqual([{ season: 1, ranges: [[6, 6]] }]);
    expect(applyVideos(once, [{ season: 1, episode: 6, at: 100, watched: true }])).toEqual(once);
  });

  it("takes a mark away without touching the episodes beside it", () => {
    const before: Progress = { ...nothing, watchedEpisodes: [{ season: 1, ranges: [[1, 5]] }] };
    const after = applyVideos(before, [{ season: 1, episode: 3, at: 100, watched: false }]);
    expect(after.watchedEpisodes).toEqual([{ season: 1, ranges: [[1, 2], [4, 5]] }]);
  });

  it("leaves no empty season behind", () => {
    const before: Progress = { ...nothing, watchedEpisodes: [{ season: 2, ranges: [[4, 4]] }] };
    expect(applyVideos(before, [{ season: 2, episode: 4, at: 100, watched: false }]).watchedEpisodes).toEqual([]);
  });

  it("never changes the progress that it was given", () => {
    const before: Progress = { ...nothing, watchedEpisodes: [{ season: 1, ranges: [[1, 3]] }] };
    applyVideos(before, [{ season: 1, episode: 4, at: 100, watched: true }]);
    expect(before.watchedEpisodes).toEqual([{ season: 1, ranges: [[1, 3]] }]);
  });

  it("keeps a watched mark that is left out", () => {
    const before: Progress = { ...nothing, isMovieWatched: true };
    expect(applyVideos(before, [{ at: 100, position: null }]).isMovieWatched).toBe(true);
  });

  it("saves the place of a movie without a season or an episode", () => {
    const after = applyVideos(nothing, [{ at: 100, position: { seconds: 1660, length: 7260 } }]);
    expect(after.positions).toEqual([{ seconds: 1660, length: 7260, at: 100 }]);
  });

  it("replaces a place with a newer one, and keeps the places of other episodes", () => {
    const before: Progress = { ...nothing, positions: [place(6, 100), place(7, 100)] };
    const after = applyVideos(before, [{ season: 1, episode: 6, at: 200, position: { seconds: 90, length: 2700 } }]);
    expect(after.positions).toEqual([{ ...place(6, 200), seconds: 90 }, place(7, 100)]);
  });

  it.each([{ seconds: 90, length: 2700 }, null])("ignores %j when the account has a later place", (position) => {
    const before: Progress = { ...nothing, positions: [place(6, 300)] };
    expect(applyVideos(before, [{ season: 1, episode: 6, at: 200, position }])).toEqual(before);
  });

  it("removes a place with null", () => {
    const before: Progress = { ...nothing, positions: [place(6, 100)] };
    expect(applyVideos(before, [{ season: 1, episode: 6, at: 200, position: null }]).positions).toEqual([]);
  });

  it("removes the place of a video that becomes watched, also when nothing is said about the place", () => {
    const before: Progress = { ...nothing, positions: [place(6, 100)] };
    expect(applyVideos(before, [{ season: 1, episode: 6, at: 200, watched: true }]).positions).toEqual([]);
  });

  it("keeps the place of a video that is watched again", () => {
    const before: Progress = { ...nothing, watchedEpisodes: [{ season: 1, ranges: [[6, 6]] }] };
    const again = { season: 1, episode: 6, at: 200, position: { seconds: 60, length: 2700 } };
    const after = applyVideos(before, [again]);
    expect(after.positions).toEqual([place(6, 200)]);
    expect(applyVideos(after, [{ ...again, watched: true }])).toEqual(after);
  });
});

describe("statusOf", () => {
  const watched = (to: number, season = 1) => [{ season, ranges: [[1, to]] as [number, number][] }];

  it("follows a movie from the list to watching to watched", () => {
    const started: Progress = { ...nothing, positions: [{ seconds: 60, length: 7200, at: 1 }] };
    expect(statusOf("movie", nothing, 0)).toBe("want_to_watch");
    expect(statusOf("movie", started, 0)).toBe("currently_watching");
    expect(statusOf("movie", { ...started, isMovieWatched: true }, 0)).toBe("watched");
  });

  it("follows a series by its number of watched episodes", () => {
    expect(statusOf("tv", nothing, 10)).toBe("want_to_watch");
    expect(statusOf("tv", { ...nothing, watchedEpisodes: watched(9) }, 10)).toBe("currently_watching");
    expect(statusOf("tv", { ...nothing, watchedEpisodes: watched(10) }, 10)).toBe("watched");
  });

  it("counts a series as started from its first minute", () => {
    expect(statusOf("tv", { ...nothing, positions: [place(1, 1)] }, 10)).toBe("currently_watching");
    expect(statusOf("tv", { ...nothing, positions: [place(1, 1, 0)] }, 10)).toBe("currently_watching");
  });

  it("goes back to watching when a new episode of a finished series is started", () => {
    const progress: Progress = { ...nothing, watchedEpisodes: watched(10), positions: [place(11, 1)] };
    expect(statusOf("tv", progress, 10)).toBe("currently_watching");
  });

  it("leaves a finished series as watched while an old episode or a special is played", () => {
    const again: Progress = { ...nothing, watchedEpisodes: watched(10), positions: [place(3, 1)] };
    const special: Progress = { ...nothing, watchedEpisodes: watched(10), positions: [place(1, 1, 0)] };
    expect(statusOf("tv", again, 10)).toBe("watched");
    expect(statusOf("tv", special, 10)).toBe("watched");
  });
});

describe("dropFinishedPlaces", () => {
  it("drops the places of the episodes that became watched, and no others", () => {
    const before = [{ season: 1, ranges: [[1, 1]] as [number, number][] }];
    const after = [{ season: 1, ranges: [[1, 3]] as [number, number][] }];
    // Episode 1 was watched before, so its place is from watching it again
    expect(dropFinishedPlaces([place(1, 1), place(3, 1), place(4, 1)], before, after)).toEqual([place(1, 1), place(4, 1)]);
  });
});

describe("mergePlaces", () => {
  it("keeps the newest place of each video", () => {
    expect(mergePlaces([place(1, 10), place(2, 10)], [place(1, 5), place(2, 20), place(3, 1)])).toEqual([
      place(1, 10),
      place(2, 20),
      place(3, 1),
    ]);
  });
});
