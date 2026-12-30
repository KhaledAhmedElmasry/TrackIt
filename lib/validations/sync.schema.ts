/**
 * Zod Schemas for the Sync with Forgaya, the Windows App
 */

import { z } from "zod";

const MAX_TITLES = 100;
const MAX_VIDEOS = 2000;

const wholeNumber = z.number().int().min(0);
const placeInVideo = { seconds: wholeNumber, length: z.number().int().positive() };

/** Where the viewer stopped, as it is saved and exported */
export const watchPositionSchema = z.object({
  season: wholeNumber.optional(),
  episode: wholeNumber.optional(),
  ...placeInVideo,
  at: wholeNumber,
});

const videoSchema = z.object({
  season: wholeNumber.optional(),
  episode: wholeNumber.optional(),
  at: wholeNumber,
  watched: z.boolean().optional(),
  position: z.object(placeInVideo).nullable().optional(),
});

const titleSchema = z
  .object({
    tmdbId: z.number().int().positive(),
    mediaType: z.enum(["movie", "tv"]),
    title: z.string().trim().min(1).max(500),
    posterPath: z.string().max(200).nullable().default(null),
    yearRange: z.string().max(50).default(""),
    // Whether new episodes are announced. Left out, it stays
    notify: z.boolean().optional(),
    videos: z.array(videoSchema),
  })
  .refine(({ notify, videos }) => videos.length > 0 || notify !== undefined, {
    message: "A title needs a video, or whether to notify",
    path: ["videos"],
  })
  .refine(({ mediaType, notify }) => mediaType === "tv" || notify === undefined, {
    message: "Only a series has new episodes",
    path: ["notify"],
  })
  .refine(
    ({ mediaType, videos }) =>
      mediaType === "tv" ||
      (videos.length === 1 && videos[0].season === undefined && videos[0].episode === undefined),
    { message: "A movie has one video, without a season or an episode", path: ["videos"] }
  )
  .refine(
    ({ mediaType, videos }) =>
      mediaType === "movie" || videos.every((v) => v.season !== undefined && v.episode !== undefined),
    { message: "Each video of a series needs a season and an episode", path: ["videos"] }
  );

export const syncSchema = z.object({
  changes: z
    .array(titleSchema)
    .max(MAX_TITLES, `At most ${MAX_TITLES} titles at a time`)
    .refine((changes) => changes.reduce((sum, c) => sum + c.videos.length, 0) <= MAX_VIDEOS, {
      message: `At most ${MAX_VIDEOS} videos at a time`,
    }),
});

export type TitleChange = z.infer<typeof titleSchema>;
