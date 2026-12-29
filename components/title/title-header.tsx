import type { ReactNode } from "react";
import { Poster } from "@/components/ui/poster";
import type { TitleChange, TrackedTitle } from "@/lib/client/title-changes";
import type { TmdbTitleDetail } from "@/lib/services/tmdb.service";
import { detailsLine } from "./title-details";

/** What every part of the page gets. */
export interface TitleParts {
  details: TmdbTitleDetail;
  tracked: TrackedTitle | null;
  change: (change: TitleChange) => void;
}

interface TitleHeaderProps {
  details: TmdbTitleDetail;
  /** How far the viewer is. */
  progress?: ReactNode;
  /** The buttons. */
  children: ReactNode;
}

/** The poster with what the title is. On a phone the longer parts go under it. */
export function TitleHeader({ details, progress, children }: TitleHeaderProps) {
  const { posterPath, mediaType, title, overview } = details;
  return (
    <header className="grid grid-cols-[132px_1fr] grid-rows-[auto_1fr] gap-x-[18px] md:grid-cols-[200px_1fr] md:grid-rows-[auto_auto_auto_1fr] md:gap-x-[30px]">
      <span className="relative row-span-2 block aspect-2/3 self-start overflow-hidden rounded-card bg-surface md:row-span-4">
        <Poster path={posterPath} mediaType={mediaType} isFirst />
      </span>
      <div className="min-w-0">
        <h1 dir="auto" className="text-left font-bold text-[28px] leading-tight wrap-anywhere md:text-[40px]">
          {title}
        </h1>
        <p className="mt-1.5 text-[15px] text-info md:text-base">{detailsLine(details)}</p>
      </div>
      <div className="mt-3 min-w-0 md:order-1 md:col-start-2">{progress}</div>
      {overview && (
        <p dir="auto" className="col-span-2 mt-4 max-w-[640px] text-left text-[17px] leading-[25px] md:col-span-1 md:col-start-2 md:mt-3">
          {overview}
        </p>
      )}
      <div className="col-span-2 mt-5 flex flex-col gap-2 md:order-2 md:col-span-1 md:col-start-2 md:items-start">
        {children}
      </div>
    </header>
  );
}
