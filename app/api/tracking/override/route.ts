import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { handleApiError } from "@/lib/errors/app-error";
import { readJson } from "@/lib/utils/read-json";

const OverrideSchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(["movie", "tv"]),
  override: z.enum(["dropped", "on_hold"]).nullable(),
});

/**
 * POST /api/tracking/override
 * Sets a manual status override ("dropped" | "on_hold" | null).
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const parsed = OverrideSchema.parse(await readJson(req));

    await TrackingService.setOverride(
      session.user.id,
      parsed.tmdbId,
      parsed.mediaType,
      parsed.override
    );

    return NextResponse.json({
      success: true,
      message: parsed.override ? `Status override set to ${parsed.override}` : "Status override cleared",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
