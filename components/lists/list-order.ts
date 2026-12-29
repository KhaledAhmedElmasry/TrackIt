import type { WatchStatus } from "@/lib/models/types";

/** The lists, in the order they are shown everywhere. */
export const LISTS = ["currently_watching", "want_to_watch", "watched"] as const satisfies readonly WatchStatus[];
