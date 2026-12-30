/**
 * Notifications on the Site
 *
 * What the bell in the menu counts and the Notifications page lists. Forgaya shows the
 * same ones. Nothing is sent to a phone.
 */

import { ObjectId } from "mongodb";
import { getDb } from "../db/mongodb";
import { MediaType, NotificationDocument } from "../models/types";

/** The episode that a notification is about. */
type AboutEpisode = Required<Pick<NotificationDocument, "tmdbId" | "seasonNumber" | "episodeNumber" | "episodeName">>;

/** Older ones only have the title in their link. */
function withTitle(notification: NotificationDocument): NotificationDocument {
  const linked = /^\/title\/(movie|tv)\/(\d+)$/.exec(notification.link ?? "");
  if (notification.tmdbId || !linked) return notification;
  return { ...notification, tmdbId: Number(linked[2]), mediaType: linked[1] as MediaType };
}

export class NotificationService {
  /**
   * Creates an in-app notification record in MongoDB.
   */
  static async createInAppNotification(params: {
    userId: string | ObjectId;
    title: string;
    message: string;
    link?: string;
    type?: "new_episode" | "system";
    episode?: AboutEpisode;
  }): Promise<NotificationDocument> {
    const { userId, title, message, link, type = "new_episode", episode } = params;
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    const doc: NotificationDocument = {
      userId: userObjectId,
      title,
      message,
      link: link || null,
      type,
      ...(episode && { mediaType: "tv" as const, ...episode }),
      read: false,
      createdAt: new Date(),
    };

    const res = await db.collection<NotificationDocument>("notifications").insertOne(doc);
    return { ...doc, _id: res.insertedId };
  }

  /**
   * Fetches user's in-app notifications and total unread count.
   */
  static async getUserNotifications(userId: string | ObjectId, limit = 50): Promise<{
    notifications: NotificationDocument[];
    unreadCount: number;
  }> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    const [notifications, unreadCount] = await Promise.all([
      db
        .collection<NotificationDocument>("notifications")
        .find({ userId: userObjectId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray(),
      db
        .collection("notifications")
        .countDocuments({ userId: userObjectId, read: false }),
    ]);

    return { notifications: notifications.map(withTitle), unreadCount };
  }

  /**
   * Counts the user's unread in-app notifications.
   */
  static async getUnreadCount(userId: string | ObjectId): Promise<number> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();
    return db.collection("notifications").countDocuments({ userId: userObjectId, read: false });
  }

  /**
   * Marks a single notification or all user notifications as read.
   */
  static async markAsRead(userId: string | ObjectId, notificationId?: string): Promise<void> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();

    if (notificationId) {
      await db.collection("notifications").updateOne(
        { _id: new ObjectId(notificationId), userId: userObjectId },
        { $set: { read: true, readAt: new Date() } }
      );
    } else {
      await db.collection("notifications").updateMany(
        { userId: userObjectId, read: false },
        { $set: { read: true, readAt: new Date() } }
      );
    }
  }

  /**
   * Deletes the given notifications (or all of them when ids is omitted) for one user.
   * Always scoped by userId, so ids belonging to other users are ignored.
   */
  static async deleteNotifications(userId: string | ObjectId, ids?: string[]): Promise<number> {
    const userObjectId = typeof userId === "string" ? new ObjectId(userId) : userId;
    const db = await getDb();
    const filter = ids
      ? { userId: userObjectId, _id: { $in: ids.map((id) => new ObjectId(id)) } }
      : { userId: userObjectId };
    const res = await db.collection("notifications").deleteMany(filter);
    return res.deletedCount;
  }

  /**
   * Cleans up read notifications older than 30 days (run by daily cron).
   */
  static async cleanupOldNotifications(days = 30): Promise<number> {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const db = await getDb();
    const res = await db.collection("notifications").deleteMany({
      read: true,
      createdAt: { $lt: cutoff },
    });
    return res.deletedCount;
  }
}

