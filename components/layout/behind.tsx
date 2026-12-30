"use client";

import { Poster } from "@/components/ui/poster";
import { useShownPicture } from "@/lib/client/big-picture";

/** What lies behind every page: soft glows, and the big picture of a page that has one. */
export function Behind() {
  const picture = useShownPicture();
  return (
    <>
      <div aria-hidden="true" className="glow pointer-events-none fixed inset-0 -z-10 max-md:opacity-50" />
      {picture && (
        <div
          key={picture}
          aria-hidden="true"
          className="animate-appear pointer-events-none absolute inset-x-0 top-0 -z-10 h-[440px] overflow-hidden bg-background mask-b-from-60% md:h-[clamp(560px,46vw,860px)]"
        >
          <Poster path={picture} mediaType="tv" kind="large" isFirst />
          <span className="picture-shade absolute inset-0" />
        </div>
      )}
    </>
  );
}
