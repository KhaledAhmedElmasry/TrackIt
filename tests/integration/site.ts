/** What the tests of the site's own calls share: a signed-in viewer, and what TMDB would say. */

import { NextRequest, type NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { createSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/mongodb";
import type { TrackedItemDocument } from "@/lib/models/types";

const DAY = 24 * 60 * 60 * 1000;
export const isoDay = (daysFromNow: number) => new Date(Date.now() + daysFromNow * DAY).toISOString().slice(0, 10);

export const items = async () => (await getDb()).collection<TrackedItemDocument>("tracked_items");

/** Adds a viewer and gives their id with the value of their session cookie. */
export async function newViewer(): Promise<{ userId: ObjectId; cookie: string }> {
  const userId = new ObjectId();
  const user = { _id: userId, email: `${userId}@example.com`, isVerified: true, ntfyTopic: "", createdAt: new Date() };
  await (await getDb()).collection("users").insertOne(user);
  return { userId, cookie: await createSession(userId) };
}

export async function follow(userId: ObjectId, changes: Partial<TrackedItemDocument> = {}): Promise<void> {
  const longAgo = new Date(Date.now() - 30 * DAY);
  await (await items()).insertOne({
    userId,
    tmdbId: 202,
    mediaType: "tv",
    status: "currently_watching",
    override: null,
    rating: null,
    notify: true,
    minimalSnapshot: { title: "Northern Lights", posterPath: null },
    lastSeenAiredEpisode: null,
    watchedEpisodes: [],
    createdAt: longAgo,
    updatedAt: longAgo,
    ...changes,
  });
}

const cache = async (cacheKey: string, data: object) =>
  (await getDb())
    .collection("metadata_cache")
    .updateOne({ cacheKey }, { $set: { data, expiresAt: new Date(Date.now() + DAY) } }, { upsert: true });

/** The details of a series, as they are kept from TMDB. `seasons` gives the size of each season. */
export async function knowSeries(seasons: Record<number, number>, tmdbId = 202, more: object = {}): Promise<void> {
  const seasonsSummary = Object.entries(seasons).map(([number, episodeCount]) => ({
    seasonNumber: Number(number),
    name: `Season ${number}`,
    episodeCount,
    airDate: null,
  }));
  const totalEpisodes = seasonsSummary.filter((s) => s.seasonNumber > 0).reduce((sum, s) => sum + s.episodeCount, 0);
  await cache(`tmdb:detail:tv:${tmdbId}`, { title: "Northern Lights", seasonsSummary, totalEpisodes, ...more });
}

/** The episodes of one season, as they are kept from TMDB. The last ones can still have to air. */
export async function knowSeason(
  season: number,
  from: number,
  to: number,
  notAired = 0,
  tmdbId = 202,
  more: object = {}
): Promise<void> {
  const episodes = Array.from({ length: to - from + 1 }, (_, index) => {
    const episodeNumber = from + index;
    const isAired = episodeNumber <= to - notAired;
    return {
      episodeNumber,
      seasonNumber: season,
      name: `Part ${episodeNumber}`,
      airDate: isoDay(isAired ? -10 : 10),
      isAired,
      ...more,
    };
  });
  const airedEpisodesCount = episodes.length - notAired;
  const data = { seasonNumber: season, episodes, totalEpisodes: episodes.length, airedEpisodesCount };
  await cache(`tmdb:season:${tmdbId}:${season}`, data);
}

export async function forgetTmdb(): Promise<void> {
  await (await getDb()).collection("metadata_cache").deleteMany({});
}

export async function call(
  handler: (request: NextRequest) => Promise<NextResponse>,
  body: object | string,
  method = "PUT"
) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const response = await handler(new NextRequest("http://localhost/api/tracking", { method, body: text }));
  return { status: response.status, ...(await response.json()) };
}
