"use client";

import { useState } from "react";
import Image from "next/image";
import type { MediaType } from "@/lib/models/types";
import { Icon } from "./icon";

const SIZES = { poster: "w342", large: "w1280", wide: "w780", still: "w300" } as const;

interface PosterProps {
  /** The path of the picture in TMDB. */
  path: string | null | undefined;
  mediaType: MediaType;
  kind?: keyof typeof SIZES;
  /** It is at the top of the page, so it should not wait. */
  isFirst?: boolean;
}

/** Fills the box around it with a picture from TMDB. The name has to be beside it. */
export function Poster({ path, mediaType, kind = "poster", isFirst = false }: PosterProps) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!path || path === broken) {
    return (
      <span className="absolute inset-0 flex items-center justify-center text-muted">
        <Icon name={mediaType === "movie" ? "movies" : "series"} size={44} />
      </span>
    );
  }
  return (
    <Image
      src={`https://image.tmdb.org/t/p/${SIZES[kind]}${path}`}
      alt=""
      fill
      priority={isFirst}
      onError={() => setBroken(path)}
      className={`object-cover ${kind === "large" || kind === "wide" ? "animate-fade" : ""}`}
    />
  );
}
