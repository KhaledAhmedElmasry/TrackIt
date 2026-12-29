/** A pretend TMDB with the made-up titles, in the shape of the real one. */
import http from "node:http";
import { TMDB } from "../addresses.ts";
import { EPISODE_NAMES, MOVIES, SERIES, SET } from "../titles.ts";

const DAY = 24 * 60 * 60 * 1000;
const day = (daysFromNow: number) => new Date(Date.now() + daysFromNow * DAY).toISOString().slice(0, 10);
const today = day(0);

const seriesRow = (id: number) => ({
  id,
  media_type: "tv",
  name: SERIES[id].name,
  first_air_date: `${SERIES[id].year}-03-04`,
  poster_path: `/tv${id}.svg`,
  backdrop_path: `/tv${id}.svg`,
  overview: SERIES[id].overview,
  popularity: 10,
  vote_average: 7.4,
});
const movieRow = (id: number) => ({
  id,
  media_type: "movie",
  title: MOVIES[id].name,
  release_date: `${MOVIES[id].year}-05-12`,
  poster_path: `/movie${id}.svg`,
  backdrop_path: `/movie${id}.svg`,
  overview: `${MOVIES[id].name} is a movie that does not exist.`,
  popularity: 9,
  vote_average: 7.1,
});

/** One episode a week, and a year between the seasons. */
function episodesOf(id: number, season: number) {
  const { seasons, lastAirsIn } = SERIES[id];
  const count = season === 0 ? 2 : seasons[season - 1];
  if (!count) return null;
  return Array.from({ length: count }, (_, index) => ({
    season_number: season,
    episode_number: index + 1,
    name: EPISODE_NAMES[(index + season * 5) % EPISODE_NAMES.length],
    overview: "Somebody opens a door that was closed for a long time.",
    air_date: day(lastAirsIn - 7 * (count - 1 - index) - 364 * (seasons.length - Math.max(season, 1))),
    runtime: 47,
    still_path: `/tv${id}.svg`,
  }));
}

const isKnown = <T>(titles: Record<number, T>, id: string) => Object.hasOwn(titles, id);
const idsOf = (titles: object) => Object.keys(titles).map(Number);

function answer(path: string, params: URLSearchParams): object | null {
  if (path === "/3/search/multi") {
    const words = (params.get("query") ?? "").toLowerCase();
    const results = [...idsOf(SERIES).map(seriesRow), ...idsOf(MOVIES).map(movieRow)].filter((row) =>
      ("name" in row ? row.name : row.title).toLowerCase().includes(words)
    );
    return { page: 1, results, total_results: results.length, total_pages: 1 };
  }
  if (path === `/3/collection/${SET.id}`) {
    const parts = idsOf(MOVIES).filter((id) => MOVIES[id].isInSet);
    return { ...SET, overview: "", poster_path: null, parts: parts.map(movieRow) };
  }

  const [, kind, id, , season] = /^\/3\/(movie|tv)\/(\d+)(\/season\/(\d+))?$/.exec(path) ?? [];
  if (kind === "movie" && isKnown(MOVIES, id)) {
    const { minutes, isInSet } = MOVIES[Number(id)];
    return {
      ...movieRow(Number(id)),
      status: "Released",
      runtime: minutes,
      genres: [{ name: "Drama" }],
      belongs_to_collection: isInSet ? { ...SET, poster_path: null } : null,
    };
  }
  if (kind !== "tv" || !isKnown(SERIES, id)) return null;

  const series = SERIES[Number(id)];
  if (season !== undefined) {
    const episodes = episodesOf(Number(id), Number(season));
    return episodes && { season_number: Number(season), name: `Season ${season}`, episodes };
  }

  const all = series.seasons.flatMap((_, index) => episodesOf(Number(id), index + 1)!);
  const seasons = series.seasons.map((episode_count, index) => ({
    season_number: index + 1,
    name: `Season ${index + 1}`,
    episode_count,
    air_date: null,
  }));
  const specials = { season_number: 0, name: "Specials", episode_count: 2, air_date: null };
  return {
    ...seriesRow(Number(id)),
    status: series.hasEnded ? "Ended" : "Returning Series",
    last_air_date: all.at(-1)!.air_date,
    genres: [{ name: "Drama" }, { name: "Mystery" }],
    number_of_seasons: seasons.length,
    number_of_episodes: all.length,
    episode_run_time: [47],
    seasons: series.hasSpecials ? [specials, ...seasons] : seasons,
    next_episode_to_air: all.find((episode) => episode.air_date > today) ?? null,
    last_episode_to_air: all.findLast((episode) => episode.air_date <= today) ?? null,
  };
}

http
  .createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", TMDB);
    if (pathname === "/ready") return response.end("ready");
    const found = answer(pathname, searchParams);
    response.writeHead(found ? 200 : 404, { "Content-Type": "application/json" });
    response.end(JSON.stringify(found ?? { status_message: "Not found" }));
  })
  .listen(Number(new URL(TMDB).port), "127.0.0.1");
