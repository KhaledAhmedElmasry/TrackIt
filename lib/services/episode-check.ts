/**
 * The Check for New Episodes
 *
 * Asks TMDB for the last episode of each series that somebody is notified about, and adds a
 * notification for what is new. What counts as new is in lib/utils/new-episode.ts.
 *
 * It runs for everybody once a day, and for one viewer when they come by, on the site or
 * with Forgaya. So nothing is lost when a daily run does not happen.
 */

import { ObjectId } from "mongodb";
import { getDb } from "../db/mongodb";
import type { TrackedItemDocument, UserDocument } from "../models/types";
import { mapFewAtOnce } from "../utils/few-at-once";
import { checkNewEpisode, isLaterEpisode, newsMessage } from "../utils/new-episode";
import { KeyService } from "./key.service";
import { NotificationService } from "./notification.service";
import { TmdbService } from "./tmdb.service";

/** How long the last check of a viewer is good for. */
const FRESH_MS = 6 * 60 * 60 * 1000;
/** A check stops here, so that it ends before the server stops it. */
const TIME_MS = 45_000;

export interface CheckResult {
  uniqueSeriesChecked: number;
  processedSeriesCount: number;
  newEpisodesDetected: number;
}

export class EpisodeCheck {
  static isDue(lastCheck: Date | undefined): boolean {
    return !lastCheck || Date.now() - lastCheck.getTime() > FRESH_MS;
  }

  static async forEverybody(): Promise<CheckResult> {
    return this.check({});
  }

  /** Checks the series of one viewer, if nobody did in the last hours. */
  static async forViewer(userId: string): Promise<void> {
    const _id = new ObjectId(userId);
    if (!(await KeyService.getDecryptedKey(_id, "tmdb"))) return;

    const now = new Date();
    const users = (await getDb()).collection<UserDocument>("users");
    // Two pages that open together check once
    const { modifiedCount } = await users.updateOne(
      { _id, $or: [{ episodesCheckedAt: { $exists: false } }, { episodesCheckedAt: { $lt: new Date(now.getTime() - FRESH_MS) } }] },
      { $set: { episodesCheckedAt: now } }
    );
    if (modifiedCount > 0) await this.check({ userId: _id });
  }

  private static async check(whose: { userId?: ObjectId }): Promise<CheckResult> {
    const giveUpAt = Date.now() + TIME_MS;
    const followed = await (await getDb())
      .collection<TrackedItemDocument>("tracked_items")
      .find({ ...whose, mediaType: "tv", notify: true })
      .toArray();
    const bySeries = Map.groupBy(followed, ({ tmdbId }) => tmdbId);

    let processed = 0;
    const news = await mapFewAtOnce([...bySeries], async ([tmdbId, items]) => {
      if (Date.now() > giveUpAt) return 0;
      processed++;
      return this.checkSeries(tmdbId, items).catch((error) => {
        console.warn(`Failed to inspect series ${tmdbId}:`, error);
        return 0;
      });
    });
    if (processed < bySeries.size) console.warn("The check for new episodes ran out of time.");

    return {
      uniqueSeriesChecked: bySeries.size,
      processedSeriesCount: processed,
      newEpisodesDetected: news.reduce((sum, count) => sum + count, 0),
    };
  }

  /** Asks TMDB once for everybody who follows the series. Gives how many were told. */
  private static async checkSeries(tmdbId: number, items: TrackedItemDocument[]): Promise<number> {
    const key = await this.anyKeyOf(items);
    if (!key) return 0;

    const { lastEpisodeToAir: aired, title } = await TmdbService.getTitleDetails(tmdbId, "tv", key, { isFresh: true });
    const today = new Date().toISOString().slice(0, 10);
    if (!aired?.airDate || aired.airDate > today) return 0;

    const tracked = (await getDb()).collection<TrackedItemDocument>("tracked_items");
    const { seasonNumber, episodeNumber, airDate } = aired;
    let told = 0;
    for (const item of items) {
      if (!isLaterEpisode(aired, item.lastSeenAiredEpisode)) continue;

      const { isNews, startsAgain } = checkNewEpisode(item, aired, today);
      const { matchedCount } = await tracked.updateOne(
        // A title that the viewer changed in the meantime waits for the next check
        { _id: item._id, updatedAt: item.updatedAt, lastSeenAiredEpisode: item.lastSeenAiredEpisode ?? null },
        {
          $set: {
            lastSeenAiredEpisode: { seasonNumber, episodeNumber, airDate },
            ...(startsAgain && { status: "currently_watching" }),
            // Only news moves a title on Home and in the sync
            ...((isNews || startsAgain) && { updatedAt: new Date() }),
          },
        }
      );
      if (!isNews || matchedCount === 0) continue;

      told++;
      await NotificationService.createInAppNotification({
        userId: item.userId,
        title: `New Episode: ${item.minimalSnapshot?.title || title}`,
        message: newsMessage(aired, item.lastSeenAiredEpisode),
        link: `/title/tv/${tmdbId}`,
        type: "new_episode",
        episode: { tmdbId, seasonNumber, episodeNumber, episodeName: aired.name || "" },
      });
    }
    return told;
  }

  private static async anyKeyOf(items: TrackedItemDocument[]): Promise<string | null> {
    for (const { userId } of items) {
      const key = await KeyService.getDecryptedKey(userId, "tmdb");
      if (key) return key;
    }
    return null;
  }
}
