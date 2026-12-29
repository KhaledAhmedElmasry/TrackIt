import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { handleApiError } from "@/lib/errors/app-error";
import { MediaType } from "@/lib/models/types";

/**
 * GET /api/tracking/item?tmdbId=...&mediaType=movie|tv
 * Retrieves user's tracking state for a specific title.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();

    const { searchParams } = new URL(req.url);
    const tmdbId = parseInt(searchParams.get("tmdbId") || "0", 10);
    const mediaType = searchParams.get("mediaType") as MediaType | null;

    if (!tmdbId || !mediaType || !["movie", "tv"].includes(mediaType)) {
      return NextResponse.json(
        { success: false, error: "Invalid tmdbId or mediaType" },
        { status: 400 }
      );
    }

    const item = await TrackingService.getTrackedItem(session.user.id, tmdbId, mediaType);

    return NextResponse.json({
      success: true,
      data: { item },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
