import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { KeyService, NO_TMDB_KEY } from "@/lib/services/key.service";
import { TmdbService } from "@/lib/services/tmdb.service";
import { TrackingService } from "@/lib/services/tracking.service";
import { handleApiError, ValidationError } from "@/lib/errors/app-error";
import { MediaType } from "@/lib/models/types";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();

    const { searchParams } = new URL(req.url);
    const tmdbIdStr = searchParams.get("id");
    const mediaType = searchParams.get("type") as MediaType;

    if (!tmdbIdStr || !mediaType || (mediaType !== "movie" && mediaType !== "tv")) {
      throw new ValidationError("Valid id and type (movie or tv) are required");
    }

    const tmdbId = parseInt(tmdbIdStr, 10);
    if (!session.user.hasTmdbKey) {
      throw new ValidationError(NO_TMDB_KEY);
    }

    // The key itself is only read when the shared cache does not have the title
    const [details, trackedItem] = await Promise.all([
      TmdbService.getTitleDetails(tmdbId, mediaType, () => KeyService.requireTmdbKey(session.user.id)),
      TrackingService.getTrackedItem(session.user.id, tmdbId, mediaType),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        details,
        tracked: trackedItem || null,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
