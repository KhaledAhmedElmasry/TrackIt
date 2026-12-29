import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { handleApiError } from "@/lib/errors/app-error";
import { readJson } from "@/lib/utils/read-json";

const SeasonWatchedSchema = z.object({
  tmdbId: z.number().int().positive(),
  seasonNumber: z.number().int().min(0),
  maxAiredEpisode: z.number().int().positive(),
  totalAiredSeriesEpisodes: z.number().int().min(0).default(0),
});

/**
 * POST /api/tracking/season
 * Marks an entire season watched up to maxAiredEpisode.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const parsed = SeasonWatchedSchema.parse(await readJson(req));

    const updated = await TrackingService.markSeasonWatched({
      userId: session.user.id,
      tmdbId: parsed.tmdbId,
      seasonNumber: parsed.seasonNumber,
      maxAiredEpisode: parsed.maxAiredEpisode,
      totalAiredSeriesEpisodes: parsed.totalAiredSeriesEpisodes,
    });

    return NextResponse.json({
      success: true,
      data: { item: updated },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
