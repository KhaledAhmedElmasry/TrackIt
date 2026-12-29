import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { handleApiError } from "@/lib/errors/app-error";
import { readJson } from "@/lib/utils/read-json";

const NotifySchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(["movie", "tv"]),
  notify: z.boolean(),
});

/**
 * POST /api/tracking/notify
 * Toggles the notification preference for a tracked title.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const parsed = NotifySchema.parse(await readJson(req));

    await TrackingService.setNotify(
      session.user.id,
      parsed.tmdbId,
      parsed.mediaType,
      parsed.notify
    );

    return NextResponse.json({
      success: true,
      message: parsed.notify ? "Notifications enabled" : "Notifications disabled",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
