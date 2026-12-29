/**
 * Tracking & Status Derivation Service
 *
 * Implements the core business logic of TrackIt:
 * - Pure compact numerical range algorithms for episode tracking ([start, end] contiguous intervals).
 * - Automatic status derivation:
 *   - No episodes watched -> "want_to_watch"
 *   - Some but not all AIRED episodes watched -> "currently_watching"
 *   - All AIRED episodes watched -> "watched"
 *   - Unaired episodes and Season 0 specials do NOT count toward totals.
 *   - Movies: Watched or Want to Watch.
 *   - A title that was stopped in the middle in Forgaya -> "currently_watching"
 * - Recomputes and indexes status on every write.
 * - Handles manual "dropped" and "on_hold" overrides.
 * - 1-5 star ratings.
 * - User isolation: all queries scoped strictly by userId.
 */

import { MongoServerError, ObjectId } from "mongodb";
import { getDb } from "../db/mongodb";
import {
  TrackedItemDocument,
  WatchStatus,
  WatchPosition,
  StatusOverride,
  MediaType,
  SeasonWatchRange,
  MinimalSnapshot,
  MetadataCacheDocument,
} from "../models/types";
import type { TmdbSeasonDetail, TmdbTitleDetail } from "./tmdb.service";
import { NotFoundError, ServiceUnavailableError, ValidationError } from "../errors/app-error";

export * from "../utils/ranges";
import {
  isEpisodeInRange,
  addEpisodeToRanges,
  addRangeToIntervals,
  removeEpisodeFromRanges,
  countTotalWatchedStandardEpisodes,
} from "../utils/ranges";
import { dropFinishedPlaces, statusOf } from "../utils/progress";

const DUPLICATE_KEY = 11000;
const MAX_WRITE_ATTEMPTS = 20;

export interface TitleKey {
  userId: ObjectId;
  tmdbId: number;
  mediaType: MediaType;
}

type NewTitle = Omit<TrackedItemDocument, "_id">;
type TitleUpdate = Partial<Omit<NewTitle, keyof TitleKey | "createdAt" | "updatedAt">>;

const toObjectId = (id: string | ObjectId) => (typeof id === "string" ? new ObjectId(id) : id);

/** A copy that can be changed while the saved seasons stay as they were. */
const copySeasons = (seasons: SeasonWatchRange[]): SeasonWatchRange[] =>
  seasons.map(({ season, ranges }) => ({ season, ranges: ranges.map(([from, to]) => [from, to]) }));

function withSeason(seasons: SeasonWatchRange[], season: number, ranges: [number, number][]): SeasonWatchRange[] {
  return seasons.some((s) => s.season === season)
    ? seasons.map((s) => (s.season === season ? { season, ranges } : s))
    : [...seasons, { season, ranges }];
}

function markUpTo(seasons: SeasonWatchRange[], season: number, lastEpisode: number): SeasonWatchRange[] {
  const ranges = seasons.find((s) => s.season === season)?.ranges ?? [];
  return withSeason(seasons, season, addRangeToIntervals(ranges, 1, lastEpisode));
}

/** Finds places in later episodes. The first season is where an unwatched series starts. */
const isAfter =
  (season: number, episode: number) =>
  (place: WatchPosition): boolean =>
    place.season! > season || (place.season === season && place.episode! > episode);

export function newTitle(key: TitleKey, snapshot: MinimalSnapshot, notify: boolean): NewTitle {
  const now = new Date();
  return {
    ...key,
    status: "want_to_watch",
    override: null,
    rating: null,
    notify,
    minimalSnapshot: snapshot,
    lastSeenAiredEpisode: null,
    watchedEpisodes: [],
    createdAt: now,
    updatedAt: now,
  };
}

// --- Tracking Service Class ---

export class TrackingService {
  /**
   * Adds a title to the user's watchlist in "want_to_watch" status.
   * Idempotent: Does not duplicate if already tracked.
   */
  static async addTitle(params: {
    userId: string | ObjectId;
    tmdbId: number;
    mediaType: MediaType;
    snapshot: MinimalSnapshot;
    notify?: boolean;
  }): Promise<TrackedItemDocument> {
    const { userId, tmdbId, mediaType, snapshot, notify = false } = params;
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();
    const collection = db.collection<TrackedItemDocument>("tracked_items");

    const result = await collection.findOneAndUpdate(
      {
        userId: userObjectId,
        tmdbId,
        mediaType,
      },
      {
        $setOnInsert: newTitle({ userId: userObjectId, tmdbId, mediaType }, snapshot, notify),
      },
      {
        upsert: true,
        returnDocument: "after",
      }
    );

    return result as TrackedItemDocument;
  }

  /**
   * Reads one title, works out what is new and writes it, but only if nobody changed
   * the title in between. Otherwise it starts again, so the site and Forgaya never
   * undo each other's changes.
   *
   * `change` gets null for a title that is not in the list, and gives a whole new
   * title to add it. It gives null to leave everything as it is.
   */
  static async changeTitle(
    key: TitleKey,
    change: (item: TrackedItemDocument | null) => Promise<TitleUpdate | NewTitle | null> | TitleUpdate | NewTitle | null
  ): Promise<TrackedItemDocument | null> {
    const db = await getDb();
    const collection = db.collection<TrackedItemDocument>("tracked_items");

    for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
      const item = await collection.findOne(key);
      const update = await change(item);
      if (!update) return item;

      if (item) {
        // Always later than before, also within the same millisecond
        const updatedAt = new Date(Math.max(Date.now(), item.updatedAt.getTime() + 1));
        const written = await collection.findOneAndUpdate(
          { _id: item._id, updatedAt: item.updatedAt },
          { $set: { ...update, updatedAt } },
          { returnDocument: "after" }
        );
        if (written) return written;
      } else {
        const added = await collection
          .updateOne(key, { $setOnInsert: update }, { upsert: true })
          .catch((error) => {
            if (error instanceof MongoServerError && error.code === DUPLICATE_KEY) return null;
            throw error;
          });
        if (added?.upsertedId) return collection.findOne({ _id: added.upsertedId });
      }
    }

    throw new ServiceUnavailableError("This title is being changed somewhere else. Please try again.");
  }

  /**
   * Writes new watched episodes of a series, and what follows from them: its status,
   * and no place left in an episode that is watched now.
   */
  private static async changeWatchedEpisodes(params: {
    userId: string | ObjectId;
    tmdbId: number;
    totalAiredEpisodes: number;
    notFoundMessage: string;
    mark: (seasons: SeasonWatchRange[]) => SeasonWatchRange[];
    notifyOnStart?: boolean;
  }): Promise<TrackedItemDocument> {
    const { userId, tmdbId, totalAiredEpisodes, notFoundMessage, mark, notifyOnStart = false } = params;
    const key: TitleKey = { userId: toObjectId(userId), tmdbId, mediaType: "tv" };

    const changed = await this.changeTitle(key, (item) => {
      if (!item) throw new NotFoundError(notFoundMessage);

      const before = item.watchedEpisodes || [];
      const watchedEpisodes = mark(copySeasons(before));
      const positions = dropFinishedPlaces(item.positions || [], before, watchedEpisodes);
      const status = statusOf("tv", { isMovieWatched: false, watchedEpisodes, positions }, totalAiredEpisodes);
      const isStarted = status === "currently_watching" && item.status === "want_to_watch";

      return {
        watchedEpisodes,
        status,
        notify: item.notify || (notifyOnStart && isStarted),
        ...(item.positions && { positions }),
      };
    });

    return changed!;
  }

  /**
   * Toggles an individual episode's watched state and updates derived status.
   * Alerts go on when the first episode of a series is ticked.
   */
  static async toggleEpisode(params: {
    userId: string | ObjectId;
    tmdbId: number;
    seasonNumber: number;
    episodeNumber: number;
    totalAiredEpisodes: number;
  }): Promise<TrackedItemDocument> {
    const { seasonNumber, episodeNumber, ...title } = params;

    return this.changeWatchedEpisodes({
      ...title,
      notFoundMessage: "Tracked series not found. Please add to your list first.",
      notifyOnStart: true,
      mark: (seasons) => {
        const ranges = seasons.find((s) => s.season === seasonNumber)?.ranges ?? [];
        const toggled = isEpisodeInRange(ranges, episodeNumber)
          ? removeEpisodeFromRanges(ranges, episodeNumber)
          : addEpisodeToRanges(ranges, episodeNumber);
        return withSeason(seasons, seasonNumber, toggled).filter((s) => s.ranges.length > 0);
      },
    });
  }

  /**
   * Marks an entire season as watched (up to maxAiredEpisode).
   */
  static async markSeasonWatched(params: {
    userId: string | ObjectId;
    tmdbId: number;
    seasonNumber: number;
    maxAiredEpisode: number;
    totalAiredSeriesEpisodes: number;
  }): Promise<TrackedItemDocument> {
    const { userId, tmdbId, seasonNumber, maxAiredEpisode, totalAiredSeriesEpisodes } = params;

    return this.changeWatchedEpisodes({
      userId,
      tmdbId,
      totalAiredEpisodes: totalAiredSeriesEpisodes,
      notFoundMessage: "Tracked series not found.",
      mark: (seasons) => markUpTo(seasons, seasonNumber, maxAiredEpisode),
    });
  }

  /**
   * "Mark all up to here": Marks all episodes from Season 1 Episode 1 up to target Season & Episode.
   */
  static async markAllUpToHere(params: {
    userId: string | ObjectId;
    tmdbId: number;
    targetSeason: number;
    targetEpisode: number;
    seasonEpisodeCounts: Record<number, number>; // season -> total episodes in that season
    totalAiredSeriesEpisodes: number;
  }): Promise<TrackedItemDocument> {
    const { userId, tmdbId, targetSeason, targetEpisode, seasonEpisodeCounts, totalAiredSeriesEpisodes } = params;

    return this.changeWatchedEpisodes({
      userId,
      tmdbId,
      totalAiredEpisodes: totalAiredSeriesEpisodes,
      notFoundMessage: "Tracked series not found.",
      mark: (seasons) => {
        let marked = seasons;
        // Mark previous seasons completely
        for (let season = 1; season < targetSeason; season++) {
          marked = markUpTo(marked, season, seasonEpisodeCounts[season] || 1);
        }
        return markUpTo(marked, targetSeason, targetEpisode);
      },
    });
  }

  /**
   * Toggles movie watched status.
   */
  static async toggleMovieWatched(
    userId: string | ObjectId,
    tmdbId: number
  ): Promise<TrackedItemDocument> {
    const key: TitleKey = { userId: toObjectId(userId), tmdbId, mediaType: "movie" };

    const changed = await this.changeTitle(key, (item) => {
      if (!item) throw new NotFoundError("Movie not found in your watchlist.");

      const isMovieWatched = item.status !== "watched";
      const positions = isMovieWatched ? [] : item.positions || [];
      return {
        status: statusOf("movie", { isMovieWatched, watchedEpisodes: [], positions }, 0),
        ...(item.positions && { positions }),
      };
    });

    return changed!;
  }

  /**
   * Sets or clears a 0-10 rating (up to 2 decimal places).
   */
  static async setRating(
    userId: string | ObjectId,
    tmdbId: number,
    mediaType: MediaType,
    rating: number | null
  ): Promise<void> {
    if (rating !== null && (rating < 0 || rating > 10)) {
      throw new ValidationError("Rating must be a number between 0 and 10");
    }

    const cleanRating = rating !== null ? Math.round(rating * 100) / 100 : null;
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    await db.collection("tracked_items").updateOne(
      { userId: userObjectId, tmdbId, mediaType },
      {
        $set: { rating: cleanRating, updatedAt: new Date() },
      }
    );
  }

  /**
   * Toggles the "notify" push notification flag for a series.
   */
  static async setNotify(
    userId: string | ObjectId,
    tmdbId: number,
    mediaType: MediaType,
    notify: boolean
  ): Promise<void> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    await db.collection("tracked_items").updateOne(
      { userId: userObjectId, tmdbId, mediaType },
      {
        $set: { notify, updatedAt: new Date() },
      }
    );
  }

  /**
   * Sets a manual status override ("dropped" | "on_hold" | null).
   */
  static async setOverride(
    userId: string | ObjectId,
    tmdbId: number,
    mediaType: MediaType,
    override: StatusOverride
  ): Promise<void> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    await db.collection("tracked_items").updateOne(
      { userId: userObjectId, tmdbId, mediaType },
      {
        $set: { override, updatedAt: new Date() },
      }
    );
  }

  /**
   * Removes a title completely from the user's tracked collection.
   */
  static async removeTitle(
    userId: string | ObjectId,
    tmdbId: number,
    mediaType: MediaType
  ): Promise<void> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();
    await db.collection("tracked_items").deleteOne({ userId: userObjectId, tmdbId, mediaType });
  }

  /**
   * Fetches the user's tracked lists by status (want_to_watch, currently_watching, watched).
   * Respects "dropped" / "on_hold" overrides by hiding them from currently_watching.
   */
  static async getUserList(params: {
    userId: string | ObjectId;
    status: WatchStatus;
    includeOverrides?: boolean;
  }): Promise<TrackedItemDocument[]> {
    const { userId, status, includeOverrides = false } = params;
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const query: any = {
      userId: userObjectId,
      status,
    };

    if (status === "currently_watching" && !includeOverrides) {
      // Hide dropped or on_hold series from active watching list
      query.override = { $in: [null, undefined] };
    }

    return db
      .collection<TrackedItemDocument>("tracked_items")
      .find(query)
      .sort({ updatedAt: -1 })
      .toArray();
  }

  /**
   * Returns a single tracked item document for a user.
   */
  static async getTrackedItem(
    userId: string | ObjectId,
    tmdbId: number,
    mediaType: MediaType
  ): Promise<TrackedItemDocument | null> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();
    return db.collection<TrackedItemDocument>("tracked_items").findOne({
      userId: userObjectId,
      tmdbId,
      mediaType,
    });
  }

  /**
   * Returns next unwatched episode per currently watching series for the "Continue Watching" row.
   */
  static async getContinueWatchingRow(
    userId: string | ObjectId
  ): Promise<Array<{ item: TrackedItemDocument; nextEpisode: { season: number; episode: number } }>> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    const activeSeries = await db
      .collection<TrackedItemDocument>("tracked_items")
      .find({
        userId: userObjectId,
        mediaType: "tv",
        status: "currently_watching",
        override: { $in: [null, undefined] },
      })
      .sort({ updatedAt: -1 })
      .limit(10)
      .toArray();

    const results: Array<{
      item: TrackedItemDocument;
      nextEpisode: { season: number; episode: number };
    }> = [];

    for (const item of activeSeries) {
      const watched = item.watchedEpisodes || [];
      // Find highest season and episode watched
      let highestSeason = 1;
      let highestEp = 0;

      for (const s of watched) {
        if (s.season > 0 && s.ranges.length > 0) {
          const maxInSeason = Math.max(...s.ranges.map((r) => r[1]));
          if (s.season > highestSeason || (s.season === highestSeason && maxInSeason > highestEp)) {
            highestSeason = s.season;
            highestEp = maxInSeason;
          }
        }
      }

      // An episode after that one that was stopped in the middle comes first
      const started = (item.positions || [])
        .filter(isAfter(highestSeason, highestEp))
        .reduce<WatchPosition | null>((newest, p) => (newest && newest.at >= p.at ? newest : p), null);

      results.push({
        item,
        nextEpisode: {
          season: started?.season ?? highestSeason,
          episode: started?.episode ?? highestEp + 1,
        },
      });
    }

    return results;
  }
  /**
   * Everything the home screen needs in one request: in-progress series with their
   * next episode, upcoming air dates and list counts. Episode names, totals and air
   * dates come only from the shared TMDB metadata cache, so this never calls TMDB.
   */
  static async getHomeSummary(userId: string | ObjectId): Promise<HomeSummary> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();
    const tracked = db.collection<TrackedItemDocument>("tracked_items");

    const [inProgress, alertSeries, statusCounts] = await Promise.all([
      this.getContinueWatchingRow(userObjectId),
      tracked
        .find(
          { userId: userObjectId, mediaType: "tv", $or: [{ notify: true }, { status: "currently_watching" }] },
          { projection: { tmdbId: 1, minimalSnapshot: 1 } }
        )
        .limit(100)
        .toArray(),
      tracked
        .aggregate<{ _id: WatchStatus; count: number }>([
          { $match: { userId: userObjectId } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ])
        .toArray(),
    ]);

    const detailKey = (tmdbId: number) => `tmdb:detail:tv:${tmdbId}`;
    const seasonKey = (tmdbId: number, season: number) => `tmdb:season:${tmdbId}:${season}`;
    const keys = new Set<string>();
    for (const { item, nextEpisode } of inProgress) {
      keys.add(detailKey(item.tmdbId));
      keys.add(seasonKey(item.tmdbId, nextEpisode.season));
      keys.add(seasonKey(item.tmdbId, nextEpisode.season + 1));
    }
    for (const item of alertSeries) keys.add(detailKey(item.tmdbId));

    const cacheDocs = await db
      .collection<MetadataCacheDocument>("metadata_cache")
      .find({ cacheKey: { $in: [...keys] } }, { projection: { cacheKey: 1, data: 1 } })
      .toArray();
    const cache = new Map(cacheDocs.map((doc) => [doc.cacheKey, doc.data]));
    const detailOf = (tmdbId: number) => cache.get(detailKey(tmdbId)) as TmdbTitleDetail | undefined;
    const seasonOf = (tmdbId: number, season: number) =>
      cache.get(seasonKey(tmdbId, season)) as TmdbSeasonDetail | undefined;

    const nowShowing: HomeSummary["nowShowing"] = [];
    for (const { item, nextEpisode } of inProgress) {
      let { season, episode } = nextEpisode;
      // Finished the last episode of a season: roll over to the next season's premiere
      const currentSeason = seasonOf(item.tmdbId, season);
      if (currentSeason && episode > currentSeason.totalEpisodes) {
        season += 1;
        episode = 1;
      }
      const details = detailOf(item.tmdbId);
      const episodeInfo = seasonOf(item.tmdbId, season)?.episodes.find((e) => e.episodeNumber === episode);

      nowShowing.push({
        id: item._id!.toHexString(),
        tmdbId: item.tmdbId,
        title: item.minimalSnapshot.title,
        posterPath: item.minimalSnapshot.posterPath,
        episodes: [{ season, episode, name: episodeInfo?.name || null, isAired: episodeInfo ? episodeInfo.isAired : true }],
        watchedCount: countTotalWatchedStandardEpisodes(item.watchedEpisodes || []),
        totalEpisodes: details?.totalEpisodes ?? null,
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const upcoming = alertSeries
      .map((item) => ({ item, next: detailOf(item.tmdbId)?.nextEpisodeToAir }))
      .filter(({ next }) => next?.airDate && next.airDate >= today)
      .map(({ item, next }) => ({
        tmdbId: item.tmdbId,
        title: item.minimalSnapshot.title,
        season: next!.seasonNumber,
        episode: next!.episodeNumber,
        airDate: next!.airDate,
      }))
      .sort((a, b) => a.airDate.localeCompare(b.airDate))
      .slice(0, 6);

    const counts = { want_to_watch: 0, currently_watching: 0, watched: 0 };
    for (const { _id, count } of statusCounts) {
      if (_id in counts) counts[_id] = count;
    }

    return { nowShowing, upcoming, counts };
  }
}

export interface HomeSummary {
  nowShowing: Array<{
    id: string;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    /** The next ones to watch, at most 10. Empty when TMDB could not say. */
    episodes: Array<{ season: number; episode: number; name: string | null; isAired: boolean }>;
    watchedCount: number;
    totalEpisodes: number | null;
  }>;
  upcoming: Array<{ tmdbId: number; title: string; season: number; episode: number; airDate: string }>;
  counts: Record<WatchStatus, number>;
}
