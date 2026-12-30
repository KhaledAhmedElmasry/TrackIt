/**
 * Sync with Forgaya, the Windows App
 *
 * Forgaya plays the user's own files and tells Trackema what was watched and where
 * they stopped. It sets things to a value and never toggles them, so sending the same
 * thing twice changes nothing.
 */

import { ObjectId } from "mongodb";
import { getDb } from "../db/mongodb";
import type { AuthenticatedUser } from "../auth/session";
import { MediaType, SeasonWatchRange, TrackedItemDocument, WatchPosition } from "../models/types";
import { countTotalWatchedStandardEpisodes } from "../utils/ranges";
import { mapFewAtOnce } from "../utils/few-at-once";
import { applyVideos, isAnyUnmarked, statusOf, statusOfSeries, type Progress } from "../utils/progress";
import type { TitleChange } from "../validations/sync.schema";
import { SeriesInfo } from "./series-info";
import { newTitle, TrackingService } from "./tracking.service";

export interface SyncItem {
  tmdbId: number;
  mediaType: MediaType;
  /** A title that was removed and added again has a new one. Forgaya has to see that. */
  addedAt: number;
  changedAt: number;
  watched: boolean;
  watchedEpisodes: SeasonWatchRange[];
  positions: WatchPosition[];
  /** Whether new episodes are announced. Only series have it. */
  notify?: boolean;
  /** For the switch of a series that has no files on the computer. Only series have them. */
  title?: string;
  posterPath?: string | null;
}

export interface SyncAccount {
  user: { email: string; isVerified: boolean };
  /** Tells Forgaya that this version of the site takes the switch for new episodes. */
  canNotify: true;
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
    ...(item.mediaType === "tv" && {
      notify: item.notify,
      title: item.minimalSnapshot.title,
      posterPath: item.minimalSnapshot.posterPath ?? null,
    }),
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
    titles.set(key, same ? { ...same, notify: change.notify ?? same.notify, videos: [...same.videos, ...change.videos] } : change);
  }
  return [...titles.values()];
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
      canNotify: true,
      items: items.map(toSyncItem),
    };
  }

  /** Saves what changed. Gives back the titles that were sent and are in the account. */
  static async applyChanges(userId: string, changes: TitleChange[]): Promise<{ items: SyncItem[] }> {
    const userObjectId = new ObjectId(userId);
    const info = new SeriesInfo(userObjectId);

    const items = await mapFewAtOnce(joinSameTitles(changes), (change) =>
      this.applyChange(userObjectId, change, info)
    );
    return { items: items.filter((item) => item !== null).map(toSyncItem) };
  }

  private static applyChange(
    userId: ObjectId,
    change: TitleChange,
    info: SeriesInfo
  ): Promise<TrackedItemDocument | null> {
    const { tmdbId, mediaType, title, posterPath, yearRange, notify, videos } = change;
    const key = { userId, tmdbId, mediaType };

    return TrackingService.changeTitle(key, async (item) => {
      const before = progressOf(item);
      const progress = applyVideos(before, videos);
      if (!item && isEmpty(progress)) return null;
      if (item && isSame(before, progress)) {
        return notify === undefined || notify === item.notify ? null : { notify };
      }

      const status = await this.statusAfter(item, change, before, progress, info);
      const { watchedEpisodes, positions } = progress;
      if (!item) {
        const snapshot = { tmdbId, mediaType, title, posterPath, yearRange };
        return { ...newTitle(key, snapshot, notify ?? mediaType === "tv"), status, watchedEpisodes, positions };
      }

      // The same as ticking the first episode on the site
      const isStarted = status === "currently_watching" && item.status === "want_to_watch";
      const isNotified = notify ?? (item.notify || (mediaType === "tv" && isStarted));
      return { status, watchedEpisodes, positions, notify: isNotified };
    });
  }

  private static async statusAfter(
    item: TrackedItemDocument | null,
    { tmdbId, mediaType }: TitleChange,
    before: Progress,
    progress: Progress,
    info: SeriesInfo
  ) {
    const watchedCount = countTotalWatchedStandardEpisodes(progress.watchedEpisodes);
    if (mediaType === "movie" || watchedCount === 0) return statusOf(mediaType, progress, 0);

    const wasFinished = item?.status === "watched";
    const staysFinished = wasFinished && !isAnyUnmarked(before.watchedEpisodes, progress.watchedEpisodes);
    return statusOfSeries(progress, await info.size(tmdbId, progress.watchedEpisodes), staysFinished);
  }
}
