/**
 * Sync with Forgaya, the Windows App
 *
 * Forgaya plays the user's own files and tells TrackIt what was watched and where
 * they stopped. It sets things to a value and never toggles them, so sending the same
 * thing twice changes nothing.
 */

import { ObjectId } from "mongodb";
import { getDb } from "../db/mongodb";
import type { AuthenticatedUser } from "../auth/session";
import { MediaType, SeasonWatchRange, TrackedItemDocument, WatchPosition } from "../models/types";
import { countTotalWatchedStandardEpisodes } from "../utils/ranges";
import { applyVideos, isVideoWatched, statusOf, type Progress } from "../utils/progress";
import type { TitleChange } from "../validations/sync.schema";
import { KeyService } from "./key.service";
import { TmdbService } from "./tmdb.service";
import { newTitle, TrackingService } from "./tracking.service";

const TITLES_AT_ONCE = 5;
const TMDB_PATIENCE_MS = 4000;

export interface SyncItem {
  tmdbId: number;
  mediaType: MediaType;
  /** A title that was removed and added again has a new one. Forgaya has to see that. */
  addedAt: number;
  changedAt: number;
  watched: boolean;
  watchedEpisodes: SeasonWatchRange[];
  positions: WatchPosition[];
}

export interface SyncAccount {
  user: { email: string; isVerified: boolean };
  items: SyncItem[];
}

const toSeconds = (date: Date) => Math.floor(date.getTime() / 1000);

function toSyncItem(item: TrackedItemDocument): SyncItem {
  return {
    tmdbId: item.tmdbId,
    mediaType: item.mediaType,
    addedAt: toSeconds(item.createdAt),
    changedAt: toSeconds(item.updatedAt),
    watched: item.mediaType === "movie" && item.status === "watched",
    watchedEpisodes: item.watchedEpisodes || [],
    positions: item.positions || [],
  };
}

function progressOf(item: TrackedItemDocument | null): Progress {
  return {
    isMovieWatched: item?.mediaType === "movie" && item.status === "watched",
    watchedEpisodes: item?.watchedEpisodes || [],
    positions: item?.positions || [],
  };
}

const isSame = (a: Progress, b: Progress) => JSON.stringify(a) === JSON.stringify(b);

const isEmpty = (progress: Progress) =>
  !progress.isMovieWatched && progress.watchedEpisodes.length === 0 && progress.positions.length === 0;

/** Puts changes of the same title together, so they are never written side by side. */
function joinSameTitles(changes: TitleChange[]): TitleChange[] {
  const titles = new Map<string, TitleChange>();
  for (const change of changes) {
    const key = `${change.mediaType}:${change.tmdbId}`;
    const same = titles.get(key);
    titles.set(key, same ? { ...same, videos: [...same.videos, ...change.videos] } : change);
  }
  return [...titles.values()];
}

/** Like Promise.all over the list, with only a few at a time. Keeps the order. */
async function mapFewAtOnce<T, R>(list: T[], work: (entry: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const index = next++;
      results[index] = await work(list[index]);
    }
  };
  await Promise.all(Array.from({ length: TITLES_AT_ONCE }, worker));
  return results;
}

/**
 * The number of episodes of a series, from the shared cache or from TMDB with the
 * user's own key. It is null when neither has it. A sync never fails for it, and
 * stops asking once TMDB was too slow.
 */
class EpisodeCounts {
  private key: Promise<string | null> | undefined;
  private isTmdbSlow = false;

  constructor(private readonly userId: ObjectId) {}

  async of(tmdbId: number): Promise<number | null> {
    if (this.isTmdbSlow) return null;

    let timer: NodeJS.Timeout | undefined;
    const patience = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        this.isTmdbSlow = true;
        resolve(null);
      }, TMDB_PATIENCE_MS);
    });

    try {
      return await Promise.race([this.ask(tmdbId), patience]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async ask(tmdbId: number): Promise<number | null> {
    this.key ??= KeyService.getDecryptedKey(this.userId, "tmdb").catch(() => null);
    // Without a key it still answers from the cache
    const details = await TmdbService.getTitleDetails(tmdbId, "tv", (await this.key) ?? "");
    return details.totalEpisodes || null;
  }
}

export class SyncService {
  static async getAccount(user: AuthenticatedUser): Promise<SyncAccount> {
    const db = await getDb();
    const items = await db
      .collection<TrackedItemDocument>("tracked_items")
      .find({ userId: new ObjectId(user.id) })
      .sort({ _id: 1 })
      .toArray();

    return {
      user: { email: user.email, isVerified: user.isVerified },
      items: items.map(toSyncItem),
    };
  }

  /** Saves what changed. Gives back the titles that were sent and are in the account. */
  static async applyChanges(userId: string, changes: TitleChange[]): Promise<{ items: SyncItem[] }> {
    const userObjectId = new ObjectId(userId);
    const episodeCounts = new EpisodeCounts(userObjectId);

    const items = await mapFewAtOnce(joinSameTitles(changes), (change) =>
      this.applyChange(userObjectId, change, episodeCounts)
    );
    return { items: items.filter((item) => item !== null).map(toSyncItem) };
  }

  private static applyChange(
    userId: ObjectId,
    change: TitleChange,
    episodeCounts: EpisodeCounts
  ): Promise<TrackedItemDocument | null> {
    const { tmdbId, mediaType, title, posterPath, yearRange, videos } = change;
    const key = { userId, tmdbId, mediaType };

    return TrackingService.changeTitle(key, async (item) => {
      const before = progressOf(item);
      const progress = applyVideos(before, videos);
      if (isSame(before, progress) || (!item && isEmpty(progress))) return null;

      const status = await this.statusAfter(item, change, before, progress, episodeCounts);
      const { watchedEpisodes, positions } = progress;
      if (!item) {
        const snapshot = { tmdbId, mediaType, title, posterPath, yearRange };
        return { ...newTitle(key, snapshot, mediaType === "tv"), status, watchedEpisodes, positions };
      }

      // The same as ticking the first episode on the site
      const isStarted = status === "currently_watching" && item.status === "want_to_watch";
      return { status, watchedEpisodes, positions, notify: item.notify || (mediaType === "tv" && isStarted) };
    });
  }

  private static async statusAfter(
    item: TrackedItemDocument | null,
    { tmdbId, mediaType, videos }: TitleChange,
    before: Progress,
    progress: Progress,
    episodeCounts: EpisodeCounts
  ) {
    const watchedCount = countTotalWatchedStandardEpisodes(progress.watchedEpisodes);
    if (mediaType === "movie" || watchedCount === 0) return statusOf(mediaType, progress, 0);

    const total = await episodeCounts.of(tmdbId);
    if (total !== null) return statusOf("tv", progress, total);

    // The number is not known. What was finished stays so while no mark was taken away.
    const wasFinished = item?.status === "watched";
    const isUnmarked = videos.some((v) => v.watched === false && isVideoWatched(before, v));
    return statusOf("tv", progress, wasFinished && !isUnmarked ? watchedCount : 0);
  }
}
