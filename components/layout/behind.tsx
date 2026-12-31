"use client";

import { Poster } from "@/components/ui/poster";
import { useShownPicture } from "@/lib/client/big-picture";

/** What lies behind every page and does not scroll: the picture of the page, very soft. */
export function Behind() {
  const picture = useShownPicture();
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden ground">
      {picture && (
        <div key={picture} className="absolute inset-0 animate-appear bg-background">
          {/* Drawn small and scaled up, so the blur costs little */}
          <div className="absolute -top-[5%] -left-[5%] h-[11%] w-[11%] origin-top-left scale-[10] blur-[6px] saturate-[1.15] will-change-transform">
            <Poster path={picture} mediaType="tv" kind="still" />
          </div>
          <div className="absolute inset-0 ground-shade" />
        </div>
      )}
    </div>
  );
}
