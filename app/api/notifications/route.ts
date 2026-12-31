import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors/app-error";
import { checkInPassing } from "@/lib/services/check-in-passing";
import { NotificationService } from "@/lib/services/notification.service";
import { readJson } from "@/lib/utils/read-json";

const idSchema = z.string().refine((id) => ObjectId.isValid(id), "There is no such notification.");
const readSchema = z.object({ id: idSchema.optional() });
const deleteSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ ids: z.array(idSchema).min(1).max(500) }),
]);

/**
 * GET /api/notifications
 * The newest notifications of the account and how many are unread, for the website and for
 * Forgaya. With ?countOnly=1 only the number.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { user } = session;
    checkInPassing(session);

    if (req.nextUrl.searchParams.get("countOnly") === "1") {
      const unreadCount = await NotificationService.getUnreadCount(user.id);
      return NextResponse.json({ success: true, data: { unreadCount } });
    }

    const data = await NotificationService.getUserNotifications(user.id);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/notifications
 * Marks one notification as read, or all of them without an id.
 */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession();
    const { id } = readSchema.parse(await readJson(req));
    await NotificationService.markAsRead(user.id, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * DELETE /api/notifications
 * Body: { ids: string[] } to delete specific notifications, or { all: true } to clear them all.
 */
export async function DELETE(req: NextRequest) {
  try {
    const { user } = await requireSession();
    const body = deleteSchema.parse(await readJson(req));
    const deletedCount = await NotificationService.deleteNotifications(user.id, "ids" in body ? body.ids : undefined);
    return NextResponse.json({ success: true, data: { deletedCount } });
  } catch (error) {
    return handleApiError(error);
  }
}
