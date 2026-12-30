import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse, connection } from "next/server";
import { getDb } from "@/lib/db/mongodb";
import { ensureIndexes } from "@/lib/db/init-indexes";
import { KeyService } from "@/lib/services/key.service";
import { TmdbService } from "@/lib/services/tmdb.service";
import { NotificationService } from "@/lib/services/notification.service";
import { checkNewEpisode, isLaterEpisode } from "@/lib/utils/new-episode";
import { TrackedItemDocument, UserDocument } from "@/lib/models/types";

export const maxDuration = 60; // Up to 60 seconds where supported

function secretMatches(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * GET /api/cron/daily
 *
 * Daily automated cron job:
 * 1. Checks new episode releases for all series with opted-in users. What counts as
 *    new is in lib/utils/new-episode.ts.
 * 2. Deduplicates TMDB calls across users to preserve free API quotas.
 * 3. Updates status from "watched" to "currently_watching" when new episodes air.
 * 4. Adds a notification on the site for each new episode.
 * 5. Cleans up read notifications > 30 days, expired sessions & tokens. With ?accounts=delete
 *    also accounts that were not confirmed within 7 days, which can not be undone.
 *
 * Protected by CRON_SECRET bearer token.
 */
export async function GET(req: NextRequest) {
  await connection();
  try {
    // Verify Cron Secret
    const authHeader = req.headers.get("authorization");
    const cronSecretHeader = req.headers.get("x-cron-secret");
    const expectedSecret = process.env.CRON_SECRET;

    if (!expectedSecret) {
      return NextResponse.json(
        { success: false, error: "CRON_SECRET environment variable is not configured" },
        { status: 500 }
      );
    }

    const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const isAuthorized =
      secretMatches(bearerToken, expectedSecret) || secretMatches(cronSecretHeader, expectedSecret);

    if (!isAuthorized) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid cron secret" },
        { status: 401 }
      );
    }

    const db = await getDb();
    const startTime = Date.now();

    // --- Step 1: Query all tracked TV series with notify: true ---
    const optedInItems = await db
      .collection<TrackedItemDocument>("tracked_items")
      .find({
        mediaType: "tv",
        notify: true,
      })
      .toArray();

    // Group items by tmdbId: tmdbId -> TrackedItemDocument[]
    const seriesMap = new Map<number, TrackedItemDocument[]>();
    for (const item of optedInItems) {
      const list = seriesMap.get(item.tmdbId) || [];
      list.push(item);
      seriesMap.set(item.tmdbId, list);
    }

    let processedSeriesCount = 0;
    let newEpisodesDetected = 0;

    // --- Step 2: For each unique series, fetch TMDB using an opted-in user's key ---
    for (const [tmdbId, items] of seriesMap.entries()) {
      // Safety limit: if nearing 45 seconds, break early to allow clean finish
      if (Date.now() - startTime > 45000) {
        console.warn("Cron time budget reached, concluding current batch.");
        break;
      }

      processedSeriesCount++;

      // Try finding a valid decrypted TMDB key from opted-in users
      let tmdbKey: string | null = null;
      for (const item of items) {
        tmdbKey = await KeyService.getDecryptedKey(item.userId, "tmdb");
        if (tmdbKey) break;
      }

      if (!tmdbKey) {
        continue;
      }

      try {
        const details = await TmdbService.getTitleDetails(tmdbId, "tv", tmdbKey);
        const lastAired = details.lastEpisodeToAir;

        if (!lastAired || !lastAired.airDate) {
          continue;
        }

        const todayStr = new Date().toISOString().slice(0, 10);
        // Only consider episodes that have aired on or before today
        if (lastAired.airDate > todayStr) {
          continue;
        }

        for (const item of items) {
          if (!isLaterEpisode(lastAired, item.lastSeenAiredEpisode)) continue;

          const { isNews, startsAgain } = checkNewEpisode(item, lastAired, todayStr);
          const lastSeenAiredEpisode = {
            seasonNumber: lastAired.seasonNumber,
            episodeNumber: lastAired.episodeNumber,
            airDate: lastAired.airDate,
          };
          const { matchedCount } = await db.collection<TrackedItemDocument>("tracked_items").updateOne(
            // A title that the viewer changed in the meantime waits for the next check
            { _id: item._id, updatedAt: item.updatedAt },
            {
              $set: {
                lastSeenAiredEpisode,
                ...(startsAgain && { status: "currently_watching" }),
                // Only news moves a title on Home and in the sync
                ...((isNews || startsAgain) && { updatedAt: new Date() }),
              },
            }
          );

          if (isNews && matchedCount > 0) {
            newEpisodesDetected++;

            // Create in-app notification
            const seriesTitle = item.minimalSnapshot?.title || details.title;
            await NotificationService.createInAppNotification({
              userId: item.userId,
              title: `New Episode: ${seriesTitle}`,
              message: `Season ${lastAired.seasonNumber}, Episode ${lastAired.episodeNumber} "${lastAired.name || ""}" is now available.`,
              link: `/title/tv/${tmdbId}`,
              type: "new_episode",
              episode: {
                tmdbId,
                seasonNumber: lastAired.seasonNumber,
                episodeNumber: lastAired.episodeNumber,
                episodeName: lastAired.name || "",
              },
            });
          }
        }
      } catch (err) {
        console.warn(`Failed to inspect series ${tmdbId} during cron:`, err);
      }
    }

    // --- Step 3: Maintenance Cleanups ---
    const now = new Date();

    // 1. Delete unverified accounts older than 7 days, along with their data. Only when asked to
    const deletesAccounts = req.nextUrl.searchParams.get("accounts") === "delete";
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const staleUserIds = deletesAccounts
      ? await db
          .collection<UserDocument>("users")
          .find({ isVerified: false, createdAt: { $lt: sevenDaysAgo } }, { projection: { _id: 1 } })
          .map((u) => u._id!)
          .toArray()
      : [];
    const unverifiedUsersResult = await db.collection("users").deleteMany({ _id: { $in: staleUserIds } });
    await Promise.all([
      db.collection("sessions").deleteMany({ userId: { $in: staleUserIds } }),
      db.collection("tracked_items").deleteMany({ userId: { $in: staleUserIds } }),
      db.collection("notifications").deleteMany({ userId: { $in: staleUserIds } }),
    ]);

    // 2. Delete read notifications older than 30 days
    const oldNotificationsDeleted = await NotificationService.cleanupOldNotifications(30);

    // 3. Delete expired sessions
    const expiredSessionsResult = await db.collection("sessions").deleteMany({
      expiresAt: { $lt: now },
    });

    // 4. Delete expired verification / password reset tokens
    const expiredTokensResult = await db.collection("tokens").deleteMany({
      expiresAt: { $lt: now },
    });

    // 5. Ensure indexes exist (idempotent; kept out of the request path)
    await ensureIndexes(db);

    const executionTimeMs = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      data: {
        executionTimeMs,
        uniqueSeriesChecked: seriesMap.size,
        processedSeriesCount,
        newEpisodesDetected,
        cleanups: {
          unverifiedAccountsRemoved: unverifiedUsersResult.deletedCount,
          readNotificationsRemoved: oldNotificationsDeleted,
          expiredSessionsRemoved: expiredSessionsResult.deletedCount,
          expiredTokensRemoved: expiredTokensResult.deletedCount,
        },
      },
    });
  } catch (error) {
    console.error("Daily cron job failed:", error);
    const message = error instanceof Error ? error.message : "Daily cron job encountered an error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
