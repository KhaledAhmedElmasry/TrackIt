"use client";

import { Icon } from "./icon";

interface WatchedMarkProps {
  isWatched: boolean;
  /** What it marks, for a screen reader. */
  name: string;
  onPress: () => void;
  isBusy?: boolean;
}

/** A circle with a tick when something is watched. The place to press is larger than it. */
export function WatchedMark({ isWatched, name, onPress, isBusy = false }: WatchedMarkProps) {
  return (
    <button
      type="button"
      aria-pressed={isWatched}
      aria-label={name}
      title={isWatched ? "Mark as not watched" : "Mark as watched"}
      disabled={isBusy}
      onClick={onPress}
      className="group/mark flex size-11 shrink-0 items-center justify-center rounded-full"
    >
      <span className="flex size-[30px] items-center justify-center rounded-full border-2 border-muted text-main transition-colors group-hover/mark:border-main group-aria-pressed/mark:border-main group-aria-pressed/mark:bg-main group-aria-pressed/mark:text-deep md:size-[26px]">
        {isBusy ? <Icon name="wait" size={16} /> : isWatched && <Icon name="tick" size={20} />}
      </span>
    </button>
  );
}

interface SwitchProps {
  isOn: boolean;
  label: string;
  onPress: () => void;
}

export function Switch({ isOn, label, onPress }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={label}
      onClick={onPress}
      className="group/switch flex h-11 shrink-0 items-center"
    >
      <span className="flex h-7 w-[52px] items-center rounded-full bg-line px-[3px] transition-colors group-aria-checked/switch:bg-main">
        <span className="size-[22px] rounded-full bg-deep transition-transform group-aria-checked/switch:translate-x-6" />
      </span>
    </button>
  );
}

interface ProgressBarProps {
  done: number;
  all: number;
  /** At the lower edge of a picture, or a line of its own. */
  look?: "edge" | "line" | "thick";
}

const BARS = {
  edge: "h-1.5 bg-deep/60",
  line: "h-1 rounded-full bg-line",
  thick: "h-2 rounded-full bg-raised",
} as const;

/** How much is watched. Words beside it have to say the same. */
export function ProgressBar({ done, all, look = "line" }: ProgressBarProps) {
  const percent = all > 0 ? Math.min(100, (done / all) * 100) : 0;
  return (
    <span aria-hidden="true" className={`block overflow-hidden ${BARS[look]}`}>
      <span className="block h-full rounded-[inherit] bg-main" style={{ width: `${percent}%` }} />
    </span>
  );
}
