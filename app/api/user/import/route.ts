import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/mongodb";
import { handleApiError, ValidationError } from "@/lib/errors/app-error";
import { SeriesInfo, sizeOf } from "@/lib/services/series-info";
import { detailKey } from "@/lib/services/tmdb.service";
import { addRangeToIntervals } from "@/lib/services/tracking.service";
import { dropFinishedPlaces, mergePlaces, statusOf, statusOfSeries } from "@/lib/utils/progress";
import { readJson } from "@/lib/utils/read-json";
import { watchPositionSchema } from "@/lib/validations/sync.schema";
import { TrackedItemDocument, SeasonWatchRange } from "@/lib/models/types";

const ImportItemSchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(["movie", "tv"]),
  status: z.enum(["want_to_watch", "currently_watching", "watched"]),
  override: z.enum(["dropped", "on_hold"]).nullable().optional(),
  rating: z.number().min(0).max(10).nullable().optional(),
  notify: z.boolean().optional(),
  minimalSnapshot: z.object({
    tmdbId: z.number().int().positive(),
    mediaType: z.enum(["movie", "tv"]),
    title: z.string().min(1),
    posterPath: z.string().nullable().optional(),
    yearRange: z.string().optional().default(""),
  }),
  watchedEpisodes: z
    .array(
      z.object({
        season: z.number().int().min(0),
        ranges: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0)])).max(500),
      })
    )
    .max(200)
    .optional(),
  positions: z.array(watchPositionSchema).max(5000).optional(),
});

const ImportPayloadSchema = z.object({
  version: z.number().int().optional(),
  library: z.array(ImportItemSchema).max(5000, "Import is limited to 5000 titles"),
});

/**
 * POST /api/user/import
 * Imports and merges library data from a previously exported JSON backup.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();

    const { data: parsed, error } = ImportPayloadSchema.safeParse(await readJson(req));
    if (error) {
      throw new ValidationError(`This is not a file that was exported here: ${error.issues[0]?.message}`);
    }

    const db = await getDb();
    const userObjectId = new ObjectId(session.user.id);
    const collection = db.collection<TrackedItemDocument>("tracked_items");

    // Only from the shared cache, because a whole library is too much to ask TMDB for
    const info = new SeriesInfo(userObjectId);
    await info.preload(parsed.library.filter((i) => i.mediaType === "tv").map((i) => detailKey("tv", i.tmdbId)));

    let createdCount = 0;
    let mergedCount = 0;

    for (const item of parsed.library) {
      const existing = await collection.findOne({
        userId: userObjectId,
        tmdbId: item.tmdbId,
        mediaType: item.mediaType,
      });

      if (!existing) {
        // Insert new item
        const newDoc: TrackedItemDocument = {
          userId: userObjectId,
          tmdbId: item.tmdbId,
          mediaType: item.mediaType,
          status: item.status,
          override: item.override || null,
          rating: item.rating ?? null,
          notify: item.notify ?? (item.mediaType === "tv"),
          minimalSnapshot: {
            tmdbId: item.minimalSnapshot.tmdbId,
            mediaType: item.minimalSnapshot.mediaType,
            title: item.minimalSnapshot.title,
            posterPath: item.minimalSnapshot.posterPath || null,
            yearRange: item.minimalSnapshot.yearRange,
          },
          lastSeenAiredEpisode: null,
          watchedEpisodes: (item.watchedEpisodes as SeasonWatchRange[]) || [],
          ...(item.positions && { positions: item.positions }),
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await collection.insertOne(newDoc);
        createdCount++;
      } else {
        // Merge existing item
        const mergedSeasons = [...(existing.watchedEpisodes || [])];

        if (item.watchedEpisodes && item.watchedEpisodes.length > 0) {
          for (const incomingSeason of item.watchedEpisodes) {
            let existingSeason = mergedSeasons.find((s) => s.season === incomingSeason.season);
            if (!existingSeason) {
              existingSeason = { season: incomingSeason.season, ranges: [] };
              mergedSeasons.push(existingSeason);
            }

            for (const [from, to] of incomingSeason.ranges) {
              existingSeason.ranges = addRangeToIntervals(existingSeason.ranges, from, to);
            }
          }
        }

        const isMovieWatched =
          item.mediaType === "movie" && (existing.status === "watched" || item.status === "watched");
        const mergedPositions = mergePlaces(existing.positions || [], item.positions || []);
        const positions = isMovieWatched
          ? []
          : dropFinishedPlaces(mergedPositions, [], mergedSeasons);
        const progress = { isMovieWatched, watchedEpisodes: mergedSeasons, positions };
        // An import only adds marks, so what was finished in either of the two stays so
        const wasFinished = existing.status === "watched" || item.status === "watched";
        const derivedStatus =
          item.mediaType === "movie"
            ? statusOf("movie", progress, 0)
            : statusOfSeries(progress, sizeOf(info.detailsAtHand(item.tmdbId)), wasFinished);

        await collection.updateOne(
          { _id: existing._id },
          {
            $set: {
              watchedEpisodes: mergedSeasons,
              ...((existing.positions || item.positions) && { positions }),
              status: derivedStatus,
              rating: item.rating !== undefined ? item.rating : existing.rating,
              override: item.override !== undefined ? item.override : existing.override,
              updatedAt: new Date(),
            },
          }
        );
        mergedCount++;
      }
    }

    return NextResponse.json({
      success: true,
      message: `Import complete: ${createdCount} items added, ${mergedCount} items merged.`,
      data: { createdCount, mergedCount, totalProcessed: parsed.library.length },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
