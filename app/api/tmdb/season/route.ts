import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { KeyService, NO_TMDB_KEY } from "@/lib/services/key.service";
import { TmdbService } from "@/lib/services/tmdb.service";
import { handleApiError, ValidationError } from "@/lib/errors/app-error";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();

    const { searchParams } = new URL(req.url);
    const tvId = parseInt(searchParams.get("tvId") || "", 10);
    const seasonNumber = parseInt(searchParams.get("season") || "1", 10);

    if (isNaN(tvId) || isNaN(seasonNumber)) {
      throw new ValidationError("Valid tvId and season number are required");
    }

    if (!session.user.hasTmdbKey) {
      throw new ValidationError(NO_TMDB_KEY);
    }

    // The key itself is only read when the shared cache does not have the season
    const seasonDetail = await TmdbService.getSeasonEpisodes(tvId, seasonNumber, () =>
      KeyService.requireTmdbKey(session.user.id)
    );

    return NextResponse.json({
      success: true,
      data: seasonDetail,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
