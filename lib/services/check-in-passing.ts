import { after } from "next/server";
import type { SessionContext } from "../auth/session";
import { EpisodeCheck } from "./episode-check";

/**
 * Looks for new episodes once the answer is on its way, when the viewer was not checked for
 * hours. The next answer has what it found.
 */
export function checkInPassing({ user, episodesCheckedAt }: SessionContext): void {
  if (!EpisodeCheck.isDue(episodesCheckedAt)) return;
  after(() =>
    EpisodeCheck.forViewer(user.id).catch((error) => console.warn("The check for new episodes failed:", error))
  );
}
