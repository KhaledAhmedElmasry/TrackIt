"use client";

import { useState } from "react";
import { Choice } from "@/components/ui/choice";
import { Icon } from "@/components/ui/icon";
import { ProgressBar, Switch } from "@/components/ui/marks";
import type { TitleChange, TrackedTitle } from "@/lib/client/title-changes";
import type { StatusOverride } from "@/lib/models/types";
import { LIST_NAMES } from "@/lib/utils/title-text";
import { RatingDialog } from "./rating-dialog";

interface TitleSettingsProps {
  tracked: TrackedTitle;
  change: (change: TitleChange) => void;
  /** How much of a series is watched. */
  progress?: { done: number; all: number; words: string };
}

/** What the viewer sets for a title on their lists. A phone has the first box right under the title, and the rest at the end. */
export function TitleSettings({ tracked, change, progress }: TitleSettingsProps) {
  return (
    <>
      <div className="rounded-card max-md:px-5 max-md:py-1 max-md:raised md:order-1">
        {progress && (
          <div className="border-line/80 border-b py-3.5 md:hidden">
            <p className="font-bold">{progress.words}</p>
            <span className="mt-2.5 block">
              <ProgressBar done={progress.done} all={progress.all} />
            </span>
          </div>
        )}
        <Rating rating={tracked.rating ?? null} change={change} />
      </div>
      <div className="max-md:order-2 max-md:flex max-md:flex-col max-md:gap-3.5">
        <h2 className="title-part md:hidden">On my lists</h2>
        <StatusChoice tracked={tracked} change={change} />
      </div>
      {tracked.mediaType === "tv" && (
        <div className="flex items-center justify-between gap-3 max-md:order-3 max-md:rounded-card max-md:px-5 max-md:py-2.5 max-md:raised md:order-1 lg:ml-auto">
          Notify me of new episodes
          <Switch
            label="Notify me of new episodes"
            isOn={tracked.notify}
            onPress={() => change({ type: "notify", notify: !tracked.notify })}
          />
        </div>
      )}
    </>
  );
}

function Rating({ rating, change }: { rating: number | null; change: (change: TitleChange) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex min-h-[50px] w-full items-center gap-3 text-left transition-[filter] duration-[140ms] hover:brightness-125 max-md:justify-between md:min-h-[46px] md:rounded-full md:px-5 md:raised"
      >
        My rating{" "}
        <span className="flex items-center gap-2 font-bold">
          {rating === null ? "Not rated yet" : `${rating} of 10`}
          <Icon name="next" size={16} />
        </span>
      </button>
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
    </>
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
    <Choice
      label="Status"
      options={options}
      value={tracked.override ?? null}
      onChange={(override) => change({ type: "override", override })}
    />
  );
}
