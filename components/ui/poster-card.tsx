import type { ReactNode } from "react";
import Link from "next/link";
import type { MediaType } from "@/lib/models/types";
import { Poster } from "./poster";

/** As many columns as the window has room for, and two on a phone. */
export function PosterGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(clamp(168px,11.5vw,240px),1fr))] md:gap-x-6 md:gap-y-7">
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
  /** Lies on the picture, such as a rating. It can be pressed. */
  children?: ReactNode;
  /** Under the detail, such as the list it is on. */
  note?: string;
}

/** One title on a shelf. Pressing it opens its page. */
export function PosterCard({ tmdbId, mediaType, title, posterPath, detail, children, note }: PosterCardProps) {
  return (
    <li className="group relative transition-[translate] duration-[140ms] hover:-translate-y-[5px]">
      <Link href={`/title/${mediaType}/${tmdbId}`} className="block rounded-item">
        <span className="picture relative block aspect-2/3 rounded-item bg-surface *:rounded-[inherit]">
          <Poster path={posterPath} mediaType={mediaType} />
        </span>
        <span dir="auto" className="mt-3 line-clamp-2 text-left font-bold leading-snug transition-colors wrap-anywhere group-hover:text-main">
          {title}
        </span>
        <span className="mt-0.5 block text-info text-sm">{detail}</span>
        {note && <span className="mt-0.5 block font-bold text-main text-sm">{note}</span>}
      </Link>
      {children}
    </li>
  );
}
