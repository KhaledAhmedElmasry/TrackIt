/**
 * Tracking & Status Derivation Service
 *
 * Implements the core business logic of Trackema:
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
  StatusOverride,
  MediaType,
  SeasonWatchRange,
  MinimalSnapshot,
} from "../models/types";
import { detailKey, seasonKey, type TmdbSeasonDetail, type TmdbTitleDetail } from "./tmdb.service";
import { SeriesInfo } from "./series-info";
import { findNextEpisodes, type NextEpisode } from "./next-episodes";
import { NotFoundError, ServiceUnavailableError, ValidationError } from "../errors/app-error";

export * from "../utils/ranges";
import {
  isEpisodeInRange,
  addEpisodeToRanges,
  addRangeToIntervals,
  removeEpisodeFromRanges,
} from "../utils/ranges";
import { mapFewAtOnce } from "../utils/few-at-once";
import { dropFinishedPlaces, isAnyUnmarked, statusOf, statusOfSeries } from "../utils/progress";
import { countAllEpisodes, countRealEpisodes } from "../utils/real-episodes";

const DUPLICATE_KEY = 11000;
const MAX_WRITE_ATTEMPTS = 20;
const HOME_PATIENCE_MS = 2500;

export interface TitleKey {
  userId: ObjectId;
  tmdbId: number;
  mediaType: MediaType;
}

type NewTitle = Omit<TrackedItemDocument, "_id">;
type TitleUpdate = Partial<Omit<NewTitle, keyof TitleKey | "createdAt" | "updatedAt">>;

export interface EpisodeNumber {
  seasonNumber: number;
  episodeNumber: number;
}

/** What TMDB says about a series and some of its seasons. What is not known is left out. */
interface KnownSeries {
  info: SeriesInfo;
  details: TmdbTitleDetail | null;
  seasons: Map<number, TmdbSeasonDetail>;
}

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const toObjectId = (id: string | ObjectId) => (typeof id === "string" ? new ObjectId(id) : id);

/** A copy that can be changed while the saved seasons stay as they were. */
const copySeasons = (seasons: SeasonWatchRange[]): SeasonWatchRange[] =>
  seasons.map(({ season, ranges }) => ({ season, ranges: ranges.map(([from, to]) => [from, to]) }));

function changeSeason(
  seasons: SeasonWatchRange[],
  season: number,
  change: (ranges: [number, number][]) => [number, number][]
): SeasonWatchRange[] {
  const isNew = !seasons.some((s) => s.season === season);
  return [...seasons, ...(isNew ? [{ season, ranges: [] }] : [])]
    .map((s) => (s.season === season ? { season, ranges: change(s.ranges) } : s))
    .filter(({ ranges }) => ranges.length > 0);
}

const setEpisode = (seasons: SeasonWatchRange[], { seasonNumber, episodeNumber }: EpisodeNumber, watched: boolean) =>
  changeSeason(seasons, seasonNumber, (ranges) =>
    watched ? addEpisodeToRanges(ranges, episodeNumber) : removeEpisodeFromRanges(ranges, episodeNumber)
  );

/** Marks episodes by their real numbers, or from 1 to `last` when those are not known. */
function markFirst(
  seasons: SeasonWatchRange[],
  season: number,
  last: number,
  episodes: Array<{ episodeNumber: number }> | undefined
): SeasonWatchRange[] {
  return changeSeason(seasons, season, (ranges) =>
    episodes
      ? episodes.reduce((marked, { episodeNumber }) => addEpisodeToRanges(marked, episodeNumber), ranges)
      : addRangeToIntervals(ranges, 1, last)
  );
}

function assertExists({ details, seasons }: KnownSeries, { seasonNumber, episodeNumber }: EpisodeNumber): void {
  const episodes = seasons.get(seasonNumber)?.episodes;
  const exists = episodes
    ? episodes.some((e) => e.episodeNumber === episodeNumber)
    : !details?.seasonsSummary?.length || details.seasonsSummary.some((s) => s.seasonNumber === seasonNumber);
  if (!exists) {
    throw new ValidationError(`Season ${seasonNumber}, episode ${episodeNumber} does not exist.`);
  }
}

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
   * and no place left in an episode that is watched now. Writes nothing when it is
   * so already.
   *
   * What the series has is looked up meanwhile. `fallbackTotal` is the number of episodes
   * that the page sent, for when nobody knows it here.
   */
  private static async changeWatchedEpisodes(params: {
    userId: string | ObjectId;
    tmdbId: number;
    seasonNumbers: number[];
    mark: (seasons: SeasonWatchRange[], known: KnownSeries) => SeasonWatchRange[];
    fallbackTotal?: number;
    notifyOnStart?: boolean;
  }): Promise<TrackedItemDocument> {
    const { userId, tmdbId, seasonNumbers, mark, fallbackTotal = 0, notifyOnStart = false } = params;
    const key: TitleKey = { userId: toObjectId(userId), tmdbId, mediaType: "tv" };
    const looksUp = this.lookUpSeries(userId, tmdbId, seasonNumbers);

    const changed = await this.changeTitle(key, async (item) => {
      if (!item) throw new NotFoundError("This series is not on your lists. Please add it first.");

      const known = await looksUp;
      const before = item.watchedEpisodes || [];
      const watchedEpisodes = mark(copySeasons(before), known);
      const positions = dropFinishedPlaces(item.positions || [], before, watchedEpisodes);

      const size =
        (await known.info.size(tmdbId, watchedEpisodes)) ??
        (fallbackTotal > 0 ? { totalEpisodes: fallbackTotal } : null);
      const staysFinished = item.status === "watched" && !isAnyUnmarked(before, watchedEpisodes);
      const progress = { isMovieWatched: false, watchedEpisodes, positions };
      const status = statusOfSeries(progress, size, staysFinished);
      const isStarted = status === "currently_watching" && item.status === "want_to_watch";

      if (status === item.status && isSame(watchedEpisodes, before)) return null;
      return {
        watchedEpisodes,
        status,
        notify: item.notify || (notifyOnStart && isStarted),
        ...(item.positions && { positions }),
      };
    });

    return changed!;
  }

  private static async lookUpSeries(
    userId: string | ObjectId,
    tmdbId: number,
    seasonNumbers: number[]
  ): Promise<KnownSeries> {
    const info = new SeriesInfo(userId);
    await info.preload([detailKey("tv", tmdbId), ...seasonNumbers.map((season) => seasonKey(tmdbId, season))]);

    const [details, seasons] = await Promise.all([
      info.details(tmdbId),
      mapFewAtOnce(seasonNumbers, async (season) => [season, await info.season(tmdbId, season)] as const),
    ]);
    return { info, details, seasons: new Map(seasons.filter((s): s is [number, TmdbSeasonDetail] => s[1] !== null)) };
  }

  /**
   * Sets episodes to watched or not. Saying the same again changes nothing, so a press
   * can be sent twice. Alerts go on when the first episode of a series is ticked.
   */
  static async setEpisodes(params: {
    userId: string | ObjectId;
    tmdbId: number;
    episodes: EpisodeNumber[];
    watched: boolean;
  }): Promise<TrackedItemDocument> {
    const { userId, tmdbId, episodes, watched } = params;

    return this.changeWatchedEpisodes({
      userId,
      tmdbId,
      // A mark can always be taken away, also from an episode that does not exist
      seasonNumbers: watched ? [...new Set(episodes.map((e) => e.seasonNumber))] : [],
      notifyOnStart: true,
      mark: (seasons, known) => {
        if (watched) episodes.forEach((episode) => assertExists(known, episode));
        return episodes.reduce((marked, episode) => setEpisode(marked, episode, watched), seasons);
      },
    });
  }

  /**
   * Turns the mark of one episode around. Only for pages that were open before
   * `setEpisodes`, because a press that is sent twice undoes itself here.
   */
  static async toggleEpisode(params: {
    userId: string | ObjectId;
    tmdbId: number;
    seasonNumber: number;
    episodeNumber: number;
    totalAiredEpisodes: number;
  }): Promise<TrackedItemDocument> {
    const { userId, tmdbId, seasonNumber, episodeNumber, totalAiredEpisodes } = params;
    const episode = { seasonNumber, episodeNumber };

    return this.changeWatchedEpisodes({
      userId,
      tmdbId,
      seasonNumbers: [seasonNumber],
      fallbackTotal: totalAiredEpisodes,
      notifyOnStart: true,
      mark: (seasons, known) => {
        const ranges = seasons.find((s) => s.season === seasonNumber)?.ranges ?? [];
        const watched = !isEpisodeInRange(ranges, episodeNumber);
        if (watched) assertExists(known, episode);
        return setEpisode(seasons, episode, watched);
      },
    });
  }

  /**
   * Marks a season as watched, up to the number of its episodes that aired.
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
      seasonNumbers: [seasonNumber],
      fallbackTotal: totalAiredSeriesEpisodes,
      mark: (seasons, known) => {
        const episodes = known.seasons.get(seasonNumber)?.episodes.slice(0, maxAiredEpisode);
        return markFirst(seasons, seasonNumber, maxAiredEpisode, episodes);
      },
    });
  }

  /**
   * "Mark all up to here": every season before the target, and the target season up to
   * the target episode.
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
    const target = { seasonNumber: targetSeason, episodeNumber: targetEpisode };
    const seasonsBefore = Array.from({ length: targetSeason - 1 }, (_, index) => index + 1);

    return this.changeWatchedEpisodes({
      userId,
      tmdbId,
      seasonNumbers: [...seasonsBefore.filter((season) => seasonEpisodeCounts[season]), targetSeason],
      fallbackTotal: totalAiredSeriesEpisodes,
      mark: (seasons, known) => {
        assertExists(known, target);
        const episodesOf = (season: number) => known.seasons.get(season)?.episodes;
        const marked = seasonsBefore.reduce(
          (all, season) => markFirst(all, season, seasonEpisodeCounts[season] ?? 0, episodesOf(season)),
          seasons
        );
        const upToTarget = episodesOf(targetSeason)?.filter((e) => e.episodeNumber <= targetEpisode);
        return markFirst(marked, targetSeason, targetEpisode, upToTarget);
      },
    });
  }

  /** Sets a movie to watched or not. Saying the same again changes nothing. */
  static async setMovieWatched(
    userId: string | ObjectId,
    tmdbId: number,
    watched: boolean
  ): Promise<TrackedItemDocument> {
    return this.changeMovie(userId, tmdbId, () => watched);
  }

  /** Turns the mark of a movie around. Only for pages that were open before `setMovieWatched`. */
  static async toggleMovieWatched(userId: string | ObjectId, tmdbId: number): Promise<TrackedItemDocument> {
    return this.changeMovie(userId, tmdbId, (isWatched) => !isWatched);
  }

  private static async changeMovie(
    userId: string | ObjectId,
    tmdbId: number,
    mark: (isWatched: boolean) => boolean
  ): Promise<TrackedItemDocument> {
    const key: TitleKey = { userId: toObjectId(userId), tmdbId, mediaType: "movie" };

    const changed = await this.changeTitle(key, (item) => {
      if (!item) throw new NotFoundError("This movie is not on your lists. Please add it first.");

      const isMovieWatched = mark(item.status === "watched");
      if (isMovieWatched === (item.status === "watched")) return null;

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
   * Sets whether new episodes of a series are announced on the site.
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
   * Everything the home screen needs in one request: in-progress series with their
   * next episodes, upcoming air dates and list counts. What the shared cache does not
   * have about the series in progress is asked from TMDB, for a short time.
   */
  static async getHomeSummary(userId: string | ObjectId): Promise<HomeSummary> {
    const userObjectId = toObjectId(userId);
    const db = await getDb();
    const tracked = db.collection<TrackedItemDocument>("tracked_items");

    const [inProgress, alertSeries, statusCounts] = await Promise.all([
      tracked
        .find({
          userId: userObjectId,
          mediaType: "tv",
          status: "currently_watching",
          override: { $in: [null, undefined] },
        })
        .sort({ updatedAt: -1 })
        .limit(10)
        .toArray(),
      tracked
        .find(
          {
            userId: userObjectId,
            mediaType: "tv",
            override: { $in: [null, undefined] },
            $or: [{ notify: true }, { status: "currently_watching" }],
          },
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

    const info = new SeriesInfo(userObjectId, { inAllMs: HOME_PATIENCE_MS });
    await info.preload([
      ...[...inProgress, ...alertSeries].map(({ tmdbId }) => detailKey("tv", tmdbId)),
      ...inProgress.flatMap(({ tmdbId, watchedEpisodes }) => {
        const last = Math.max(1, ...(watchedEpisodes || []).map(({ season }) => season));
        return [last - 1, last, last + 1].map((season) => seasonKey(tmdbId, season));
      }),
    ]);

    const looked = await mapFewAtOnce(inProgress, async (item) => {
      const { watchedEpisodes = [], positions = [] } = item;
      const details = await info.details(item.tmdbId);
      const size = await info.size(item.tmdbId, watchedEpisodes);
      const progress = { isMovieWatched: false, watchedEpisodes, positions };
      const isFinished = size !== null && statusOfSeries(progress, size, false) === "watched";

      const next = details && !isFinished ? await findNextEpisodes(item, details, info) : null;
      return { item, size, isFinished, next, backdropPath: details?.backdropPath ?? null };
    });

    const nowShowing = looked
      // Nothing is left of the ones with an empty list. Null only means that it is not known
      .filter(({ isFinished, next }) => !isFinished && next?.length !== 0)
      .map(({ item, size, next, backdropPath }) => ({
        id: item._id!.toHexString(),
        tmdbId: item.tmdbId,
        title: item.minimalSnapshot.title,
        posterPath: item.minimalSnapshot.posterPath,
        backdropPath,
        episodes: next ?? [],
        watchedCount: countRealEpisodes(item.watchedEpisodes || [], size?.seasons),
        totalEpisodes: size && countAllEpisodes(size),
      }));

    const today = new Date().toISOString().slice(0, 10);
    const withDates = await mapFewAtOnce(alertSeries, async (item) => {
      const details = await info.details(item.tmdbId);
      return { item, next: details?.nextEpisodeToAir, backdropPath: details?.backdropPath ?? null };
    });
    const upcoming = withDates
      .filter(({ next }) => next?.airDate && next.airDate >= today)
      .map(({ item, next, backdropPath }) => ({
        tmdbId: item.tmdbId,
        title: item.minimalSnapshot.title,
        season: next!.seasonNumber,
        episode: next!.episodeNumber,
        airDate: next!.airDate,
        backdropPath,
      }))
      .sort((a, b) => a.airDate.localeCompare(b.airDate));

    const counts = { want_to_watch: 0, currently_watching: 0, watched: 0 };
    for (const { _id, count } of statusCounts) {
      if (_id in counts) counts[_id] = count;
    }

    const finished = looked.filter(({ isFinished }) => isFinished).map(({ item }) => item);
    await this.moveToWatched(finished);
    counts.currently_watching -= finished.length;
    counts.watched += finished.length;

    return { nowShowing, upcoming, counts };
  }

  /**
   * Corrects series that were finished without anybody noticing. Their marks stay as they
   * are, and so does the time of their last change, because the viewer did not change them.
   */
  private static async moveToWatched(finished: TrackedItemDocument[]): Promise<void> {
    if (finished.length === 0) return;

    const db = await getDb();
    await db.collection<TrackedItemDocument>("tracked_items").bulkWrite(
      finished.map(({ _id, updatedAt }) => ({
        updateOne: { filter: { _id, updatedAt }, update: { $set: { status: "watched" as const } } },
      }))
    );
  }
}

export interface HomeSummary {
  nowShowing: Array<{
    id: string;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    /** A wide picture of the series. Null when TMDB has none, or could not be asked. */
    backdropPath: string | null;
    /** The next ones in order. Empty when TMDB could not say which exist. */
    episodes: NextEpisode[];
    watchedCount: number;
    totalEpisodes: number | null;
  }>;
  /** The next episode of each series that has a date, the first one first. */
  upcoming: Array<{
    tmdbId: number;
    title: string;
    season: number;
    episode: number;
    airDate: string;
    backdropPath: string | null;
  }>;
  counts: Record<WatchStatus, number>;
}
