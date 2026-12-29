import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { handleApiError } from "@/lib/errors/app-error";
import { readJson } from "@/lib/utils/read-json";

const RatingSchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(["movie", "tv"]),
  rating: z
    .number()
    .min(0, "Rating cannot be less than 0")
    .max(10, "Rating cannot exceed 10")
    .transform((val) => Math.round(val * 100) / 100)
    .nullable(),
});

/**
 * POST /api/tracking/rating
 * Sets or clears a 0-10 rating (up to 2 decimal places).
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const parsed = RatingSchema.parse(await readJson(req));

    await TrackingService.setRating(
      session.user.id,
      parsed.tmdbId,
      parsed.mediaType,
      parsed.rating
    );

    return NextResponse.json({
      success: true,
      message: parsed.rating !== null ? `Rating set to ${parsed.rating}/10` : "Rating cleared",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
