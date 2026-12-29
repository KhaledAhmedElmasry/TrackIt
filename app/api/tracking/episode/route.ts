import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { readJson } from "@/lib/utils/read-json";
import { handleApiError } from "@/lib/errors/app-error";

const EpisodeToggleSchema = z.object({
  tmdbId: z.number().int().positive(),
  seasonNumber: z.number().int().min(0),
  episodeNumber: z.number().int().positive(),
  totalAiredEpisodes: z.number().int().min(0).default(0),
});

const EpisodesSchema = z.object({
  tmdbId: z.number().int().positive(),
  episodes: z
    .array(z.object({ seasonNumber: z.number().int().min(0), episodeNumber: z.number().int().positive() }))
    .min(1)
    .max(500),
  watched: z.boolean(),
});

/**
 * PUT /api/tracking/episode
 * Sets episodes to watched or not. Sending the same twice changes nothing.
 */
export async function PUT(req: NextRequest) {
  try {
    const session = await requireSession();
    const { tmdbId, episodes, watched } = EpisodesSchema.parse(await readJson(req));

    const item = await TrackingService.setEpisodes({ userId: session.user.id, tmdbId, episodes, watched });
    return NextResponse.json({ success: true, data: { item } });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/tracking/episode
 * Turns the mark of one episode around. Only pages that were open before PUT use it.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const body = await req.json();
    const parsed = EpisodeToggleSchema.parse(body);

    const updated = await TrackingService.toggleEpisode({
      userId: session.user.id,
      tmdbId: parsed.tmdbId,
      seasonNumber: parsed.seasonNumber,
      episodeNumber: parsed.episodeNumber,
      totalAiredEpisodes: parsed.totalAiredEpisodes,
    });

    return NextResponse.json({
      success: true,
      data: { item: updated },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
