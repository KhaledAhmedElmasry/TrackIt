import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse, connection } from "next/server";
import { getDb } from "@/lib/db/mongodb";
import { ensureIndexes } from "@/lib/db/init-indexes";
import { EpisodeCheck } from "@/lib/services/episode-check";
import { NotificationService } from "@/lib/services/notification.service";
import { UserDocument } from "@/lib/models/types";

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
 * Runs once a day (vercel.json):
 * 1. Looks for new episodes for everybody. See lib/services/episode-check.ts.
 * 2. Cleans up read notifications > 30 days, expired sessions & tokens. With ?accounts=delete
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

    const startTime = Date.now();
    const checked = await EpisodeCheck.forEverybody();
    const db = await getDb();

    // --- Maintenance ---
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
        ...checked,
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
