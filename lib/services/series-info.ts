/**
 * What Is Known About Series: Their Seasons and Episodes
 *
 * It comes from the shared cache, or from TMDB with the user's own key. An answer is null
 * when neither has it. Nothing here ever fails, because a mark or the home screen must not
 * wait for TMDB for long. Once TMDB was too slow, it is not asked again.
 *
 * Make one for each request. It remembers every answer.
 */

import type { ObjectId } from "mongodb";
import type { SeasonWatchRange } from "../models/types";
import { needsList, type SeriesSize } from "../utils/real-episodes";
import { KeyService } from "./key.service";
import { detailKey, seasonKey, TmdbService, type TmdbSeasonDetail, type TmdbTitleDetail } from "./tmdb.service";

const PATIENCE_MS = 4000;

interface Patience {
  /** All questions together may take this long, and not each one. */
  inAllMs?: number;
}

export const sizeOf = (details: TmdbTitleDetail | null | undefined): SeriesSize | null =>
  details?.totalEpisodes ? { totalEpisodes: details.totalEpisodes, seasons: details.seasonsSummary } : null;

export class SeriesInfo {
  private readonly answers = new Map<string, Promise<unknown>>();
  private readonly cached = new Map<string, unknown>();
  private readonly giveUpAt: number;
  private key: Promise<string> | undefined;
  private isTmdbSlow = false;

  constructor(
    private readonly userId: string | ObjectId,
    { inAllMs = Infinity }: Patience = {}
  ) {
    this.giveUpAt = Date.now() + inAllMs;
  }

  /** Reads many from the shared cache at once, so that they are not read one by one. */
  async preload(cacheKeys: string[]): Promise<void> {
    for (const [cacheKey, data] of await TmdbService.getCachedMany(cacheKeys)) {
      this.cached.set(cacheKey, data);
    }
  }

  /** Only what is here already, and never a question to TMDB. */
  detailsAtHand(tmdbId: number): TmdbTitleDetail | null {
    return (this.cached.get(detailKey("tv", tmdbId)) as TmdbTitleDetail) ?? null;
  }

  details(tmdbId: number): Promise<TmdbTitleDetail | null> {
    return this.answer(detailKey("tv", tmdbId), () => TmdbService.getTitleDetails(tmdbId, "tv", this.tmdbKey));
  }

  season(tmdbId: number, seasonNumber: number): Promise<TmdbSeasonDetail | null> {
    return this.answer(seasonKey(tmdbId, seasonNumber), () =>
      TmdbService.getSeasonEpisodes(tmdbId, seasonNumber, this.tmdbKey)
    );
  }

  /** The size of a series, exact enough to count these marks. */
  async size(tmdbId: number, watched: SeasonWatchRange[]): Promise<SeriesSize | null> {
    const size = sizeOf(await this.details(tmdbId));
    if (!size?.seasons) return size;

    const seasons = await Promise.all(
      size.seasons.map(async ({ seasonNumber, episodeCount }) => {
        const season = { seasonNumber, episodeCount };
        const list = needsList(watched, season) ? await this.season(tmdbId, seasonNumber) : null;
        return list ? { ...season, episodes: list.episodes.map((e) => e.episodeNumber) } : season;
      })
    );
    return { ...size, seasons };
  }

  private readonly tmdbKey = () => (this.key ??= KeyService.requireTmdbKey(this.userId));

  private answer<T>(cacheKey: string, ask: () => Promise<T>): Promise<T | null> {
    const cached = this.cached.get(cacheKey);
    if (cached) return Promise.resolve(cached as T);

    const asked = this.answers.get(cacheKey) as Promise<T | null> | undefined;
    if (asked) return asked;

    const answer = this.askPatiently(ask).then((data) => {
      if (data) this.cached.set(cacheKey, data);
      return data;
    });
    this.answers.set(cacheKey, answer);
    return answer;
  }

  private async askPatiently<T>(ask: () => Promise<T>): Promise<T | null> {
    const patienceMs = Math.min(PATIENCE_MS, this.giveUpAt - Date.now());
    if (this.isTmdbSlow || patienceMs <= 0) return null;

    let timer: NodeJS.Timeout | undefined;
    const patience = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        this.isTmdbSlow = true;
        resolve(null);
      }, patienceMs);
    });

    try {
      return await Promise.race([ask(), patience]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
