"use client";

import { useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Poster } from "@/components/ui/poster";
import { useBigPicture } from "@/lib/client/big-picture";
import { useSinglePress } from "@/lib/client/double-press";
import { hrefOf, nextInWords, type Series } from "./series";

interface StageProps {
  /** At least one. */
  series: Series[];
  onWatched: (series: Series) => void;
}

/** Without a move for this long, the row has arrived. */
const STILL_MS = 200;

/** The series to go on with: one large picture, and the next one looks in beside it. */
export function Stage({ series, onWatched }: StageProps) {
  const once = useSinglePress();
  const row = useRef<HTMLUListElement>(null);
  const [place, setPlace] = useState(0);
  // A press moves a series to the front of the lists. Here it stays where the viewer pressed it
  const [order] = useState(() => series.map(({ id }) => id));
  const placeOf = ({ id }: Series) => (order.includes(id) ? order.indexOf(id) : order.length);
  const cards = [...series].sort((one, other) => placeOf(one) - placeOf(other));

  const current = Math.min(place, cards.length - 1);
  useBigPicture(cards[current].backdropPath);

  const cardAt = (at: number) => row.current?.children[at] as HTMLElement | undefined;
  /**
   * A browser takes the row back to the card it was on when something on the page changes
   * during a slide, such as a picture that arrives. So nothing snaps until the row is still.
   */
  const slide = useRef<ReturnType<typeof setTimeout>>(undefined);
  const holdUntilStill = () => {
    row.current!.style.scrollSnapType = "none";
    clearTimeout(slide.current);
    slide.current = setTimeout(() => {
      slide.current = undefined;
      row.current?.style.removeProperty("scroll-snap-type");
    }, STILL_MS);
  };
  const slideTo = (at: number) => {
    holdUntilStill();
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.current?.scrollTo({
      left: cardAt(at)!.offsetLeft - cardAt(0)!.offsetLeft,
      behavior: isCalm ? "auto" : "smooth",
    });
  };
  const follow = () => {
    if (slide.current) holdUntilStill();
    const step = (cardAt(1)?.offsetLeft ?? 0) - (cardAt(0)?.offsetLeft ?? 0);
    if (step > 0) setPlace(Math.round(row.current!.scrollLeft / step));
  };

  return (
    <section aria-label="Next to watch" className="-my-6 -mx-4 md:-mr-5 md:-ml-6">
      <ul
        ref={row}
        onScroll={follow}
        className="no-bar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-6 md:scroll-px-6 md:gap-6 md:pr-5 md:pl-6 md:mask-l-from-[calc(100%-24px)]"
      >
        {cards.map((one, at) => (
          <li
            key={one.id}
            className={`relative shrink-0 snap-start ${cards.length > 1 ? "w-[calc(100%-28px)] md:w-[calc(100%-84px)] lg:w-[calc(100%-140px)]" : "w-full"}`}
          >
            <Card
              series={one}
              isFirst={at === 0}
              isCurrent={at === current}
              // The second half of a double press must not mark whatever has moved into its place
              onWatched={() => once(at, () => onWatched(one))}
            />
            {at !== current && (
              <button
                type="button"
                aria-label={`Show ${one.title}`}
                onClick={() => slideTo(at)}
                className="absolute inset-0 rounded-stage bg-deep/45 transition-colors duration-[140ms] hover:bg-deep/25"
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

interface CardProps {
  series: Series;
  isFirst: boolean;
  isCurrent: boolean;
  onWatched: () => void;
}

function Card({ series, isFirst, isCurrent, onWatched }: CardProps) {
  return (
    <div
      inert={!isCurrent}
      className="picture relative flex h-[clamp(350px,42vh,420px)] flex-col justify-end rounded-stage bg-surface md:h-[clamp(340px,54vh,620px)]"
    >
      {/* On a phone the picture ends above the words, so none of it lies under them */}
      <span className="absolute inset-0 overflow-hidden rounded-[inherit] max-md:bottom-[34%] max-md:mask-b-from-55%">
        <Poster path={series.backdropPath} mediaType="tv" kind="large" isFirst={isFirst} />
        <span className="absolute inset-0 stage-shade" />
      </span>
      <div className="relative z-10 max-w-[720px] px-4 pb-4 md:px-7 lg:px-11 md:pb-[42px]">
        <h2 dir="auto" className="line-clamp-3 text-left title-stage wrap-anywhere md:line-clamp-2">
          {series.title}
        </h2>
        <p className="mt-2.5 line-clamp-2 wrap-anywhere md:mt-3.5 md:text-lg">{nextInWords(series)}</p>
        <div className="mt-4 flex flex-wrap gap-2 md:mt-6 md:gap-3">
          {series.episodes[0]?.isAired && (
            <Button isOnPicture onClick={onWatched}>
              {/* A phone has no room for it beside the other button */}
              <span className="max-md:hidden">
                <Icon name="tick" size={18} />
              </span>
              Mark as watched
            </Button>
          )}
          <ButtonLink href={hrefOf(series)} look="glass">
            Episodes
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
