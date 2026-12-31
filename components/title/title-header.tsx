import type { ReactNode } from "react";
import { BackButton } from "@/components/layout/back-button";
import { Poster } from "@/components/ui/poster";
import { useBigPicture } from "@/lib/client/big-picture";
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
  /** How far the viewer is, in words. A phone says it under the picture. */
  progress?: string;
  /** The buttons. */
  children: ReactNode;
}

/** What the title is, on its picture: a large card, and on a phone the top of the page. */
export function TitleHeader({ details, progress, children }: TitleHeaderProps) {
  const { backdropPath, mediaType, title, overview } = details;
  useBigPicture(backdropPath);
  return (
    <header className="relative basis-full md:flex md:min-h-[clamp(352px,21vw,540px)] md:flex-col md:justify-end md:rounded-stage md:bg-surface md:picture">
      <span
        aria-hidden="true"
        className={`absolute inset-0 overflow-hidden max-md:-inset-x-4 max-md:bottom-auto max-md:h-[calc(env(safe-area-inset-top,0px)+290px)] max-md:mask-b-from-55% md:rounded-[inherit] ${backdropPath ? "" : "max-md:hidden"}`}
      >
        <Poster path={backdropPath} mediaType={mediaType} kind="large" isFirst />
        <span className="absolute inset-0 title-shade" />
      </span>
      <div className="absolute top-[calc(env(safe-area-inset-top,0px)+16px)] left-0 z-20 md:hidden">
        <BackButton />
      </div>
      <div className={`relative z-10 md:px-7 md:py-9 lg:px-11 ${backdropPath ? "max-md:pt-[calc(env(safe-area-inset-top,0px)+252px)]" : "max-md:pt-[calc(env(safe-area-inset-top,0px)+84px)]"}`}>
        <h1 dir="auto" className="max-w-[820px] text-left title-own wrap-anywhere">
          {title}
        </h1>
        <p className="mt-2 max-w-[760px] text-balance md:mt-3">
          {detailsLine(details)}
          {progress && <span className="max-md:hidden">, {progress}</span>}
        </p>
        {overview && (
          <p dir="auto" className="mt-2 max-w-[560px] text-left text-pretty wrap-anywhere">
            {overview}
          </p>
        )}
        <div className="mt-5 flex gap-3 max-md:flex-col md:flex-wrap md:items-center">{children}</div>
      </div>
    </header>
  );
}

/** The parts of the page. A phone has them under each other, in an order of its own. */
export function TitleLayout({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-5 md:flex-row md:flex-wrap md:items-center md:gap-x-5 md:gap-y-[26px]">{children}</div>;
}
