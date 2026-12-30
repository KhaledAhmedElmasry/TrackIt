"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/marks";
import type { TitleChange, TrackedTitle } from "@/lib/client/title-changes";
import type { StatusOverride } from "@/lib/models/types";
import { LIST_NAMES } from "@/lib/utils/title-text";
import { RatingDialog } from "./rating-dialog";

interface TitleSettingsProps {
  tracked: TrackedTitle;
  change: (change: TitleChange) => void;
}

/** What the viewer sets for a title on their lists. One card on a phone, a card for each in a window. */
export function TitleSettings({ tracked, change }: TitleSettingsProps) {
  return (
    <div className="flex flex-col max-md:raised max-md:divide-y max-md:divide-line max-md:rounded-card max-md:px-5 md:flex-row md:flex-wrap md:gap-6">
      <Rating rating={tracked.rating ?? null} change={change} />
      {tracked.mediaType === "tv" && (
        <Setting isLast>
          <span className="font-bold md:hidden">Notify me of new episodes</span>
          <span className="max-md:hidden">
            <span className="block font-bold">New episodes</span>
            <span className="block text-info text-sm">Notify me on this site</span>
          </span>
          <Switch
            label="Notify me of new episodes"
            isOn={tracked.notify}
            onPress={() => change({ type: "notify", notify: !tracked.notify })}
          />
        </Setting>
      )}
      <Setting>
        <StatusChoice tracked={tracked} change={change} />
      </Setting>
    </div>
  );
}

function Setting({ isLast = false, children }: { isLast?: boolean; children: ReactNode }) {
  return (
    <div
      className={`flex min-h-[72px] items-center justify-between gap-4 py-3 md:min-h-[92px] md:flex-1 md:basis-[260px] md:raised md:rounded-card md:px-6 ${isLast ? "md:order-1" : ""}`}
    >
      {children}
    </div>
  );
}

function Rating({ rating, change }: { rating: number | null; change: (change: TitleChange) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Setting>
      <span>
        <span className="block text-info text-sm">My rating</span>
        {rating === null ? (
          <span className="block font-bold">Not rated yet</span>
        ) : (
          <span className="flex items-baseline gap-2">
            <span className="font-bold text-[26px] leading-8">{rating}</span>
            <span className="text-info text-sm">of 10</span>
          </span>
        )}
      </span>
      <Button look="second" onClick={() => setIsOpen(true)}>
        {rating === null ? "Rate it" : "Change"}
      </Button>
      {isOpen && (
        <RatingDialog
          rating={rating}
          onClose={() => setIsOpen(false)}
          onSave={(next) => {
            setIsOpen(false);
            change({ type: "rating", rating: next });
          }}
        />
      )}
    </Setting>
  );
}

/** The first one follows the marks by itself. The others are the viewer's own word. */
function StatusChoice({ tracked, change }: TitleSettingsProps) {
  const options: Array<{ value: StatusOverride; label: string }> = [
    { value: null, label: LIST_NAMES[tracked.status] },
    { value: "on_hold", label: "On hold" },
    { value: "dropped", label: "Dropped" },
  ];
  return (
    <div role="group" aria-label="Status" className="flex w-full pressed gap-1 rounded-item p-[5px]">
      {options.map(({ value, label }) => (
        <button
          key={label}
          type="button"
          aria-pressed={(tracked.override ?? null) === value}
          onClick={() => change({ type: "override", override: value })}
          className="min-h-11 flex-1 rounded-inner px-2 text-[15px] text-text/80 transition-colors duration-[140ms] hover:text-text aria-pressed:raised aria-pressed:font-bold aria-pressed:text-main"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
