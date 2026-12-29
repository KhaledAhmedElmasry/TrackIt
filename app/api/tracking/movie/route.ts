import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { readJson } from "@/lib/utils/read-json";
import { handleApiError } from "@/lib/errors/app-error";

const MovieToggleSchema = z.object({
  tmdbId: z.number().int().positive(),
});

const MovieSchema = MovieToggleSchema.extend({ watched: z.boolean() });

/**
 * PUT /api/tracking/movie
 * Sets a movie to watched or not. Sending the same twice changes nothing.
 */
export async function PUT(req: NextRequest) {
  try {
    const session = await requireSession();
    const { tmdbId, watched } = MovieSchema.parse(await readJson(req));

    const item = await TrackingService.setMovieWatched(session.user.id, tmdbId, watched);
    return NextResponse.json({ success: true, data: { item } });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/tracking/movie
 * Turns the mark of a movie around. Only pages that were open before PUT use it.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const body = await req.json();
    const parsed = MovieToggleSchema.parse(body);

    const updated = await TrackingService.toggleMovieWatched(session.user.id, parsed.tmdbId);

    return NextResponse.json({
      success: true,
      data: { item: updated },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
