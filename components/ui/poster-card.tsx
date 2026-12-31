import type { ReactNode } from "react";
import Link from "next/link";
import type { MediaType } from "@/lib/models/types";
import { ProgressBar } from "./marks";
import { Poster } from "./poster";

const COLUMNS = "md:grid md:grid-cols-[repeat(auto-fill,minmax(clamp(150px,11.6vw,240px),1fr))] md:gap-x-[22px] md:gap-y-7";

/** As many columns as the window has room for, and two on a phone. */
export function PosterGrid({ children }: { children: ReactNode }) {
  return <ul className={`grid grid-cols-2 gap-x-3.5 gap-y-6 ${COLUMNS}`}>{children}</ul>;
}

/** The same in a wide window. On a phone it is one row that slides under the finger. */
export function PosterRow({ children }: { children: ReactNode }) {
  return (
    <ul
      className={`no-bar -mx-4 flex gap-3.5 overflow-x-auto px-4 max-md:-my-2 max-md:py-2 max-md:*:w-[132px] max-md:*:shrink-0 md:mx-0 md:overflow-visible md:px-0 ${COLUMNS}`}
    >
      {children}
    </ul>
  );
}

interface PosterCardProps {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  /** Under the title, such as the year. */
  detail: string;
  /** How much of it is watched. The detail says the same in words. */
  progress?: { done: number; all: number };
  /** Lies on the picture, such as a rating. It can be pressed. */
  children?: ReactNode;
  /** Under the detail, such as the list it is on. */
  note?: string;
}

/** One title on a shelf. Pressing it opens its page. */
export function PosterCard({ tmdbId, mediaType, title, posterPath, detail, progress, children, note }: PosterCardProps) {
  return (
    <li className="group relative min-w-0">
      <Link href={`/title/${mediaType}/${tmdbId}`} className="block rounded-item">
        <span className="lifts picture relative block aspect-2/3 rounded-item bg-surface *:rounded-[inherit] group-hover:picture-lit group-has-[a:focus-visible]:picture-lit">
          <Poster path={posterPath} mediaType={mediaType} />
          {progress && (
            <span className="absolute inset-x-3 bottom-[11px] block md:inset-x-3.5 md:bottom-[13px]">
              <ProgressBar {...progress} />
            </span>
          )}
        </span>
        <span dir="auto" className="mt-3 line-clamp-2 text-left font-bold leading-snug wrap-anywhere">
          {title}
        </span>
        <span className="mt-0.5 block quiet text-sm">{detail}</span>
        {note && <span className="mt-0.5 block font-bold text-sm">{note}</span>}
      </Link>
      {/* As large as the picture, so whatever lies on it comes up with it */}
      {children && (
        <div className="lifts pointer-events-none absolute inset-x-0 top-0 aspect-2/3 [&_button]:pointer-events-auto">{children}</div>
      )}
    </li>
  );
}
