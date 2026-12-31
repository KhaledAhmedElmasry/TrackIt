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
      <span className="flex size-[30px] items-center justify-center rounded-full border-2 border-muted transition-[color,background-color,border-color,scale] duration-[140ms] group-active/mark:scale-90 group-hover/mark:border-text group-aria-pressed/mark:border-text group-aria-pressed/mark:bg-text group-aria-pressed/mark:text-deep">
        {isBusy ? <Icon name="wait" size={16} /> : isWatched && <Icon name="tick" size={18} />}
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
      <span className="pressed flex h-[30px] w-[54px] items-center rounded-full px-1 transition-colors duration-[140ms] group-aria-checked/switch:bg-main">
        <span className="size-[22px] rounded-full bg-muted transition-[translate,background-color] duration-[140ms] group-aria-checked/switch:bg-deep group-aria-checked/switch:translate-x-6" />
      </span>
    </button>
  );
}

interface ProgressBarProps {
  done: number;
  all: number;
}

/** How much is watched. Words beside it have to say the same. */
export function ProgressBar({ done, all }: ProgressBarProps) {
  const percent = all > 0 ? Math.min(100, (done / all) * 100) : 0;
  return (
    <span aria-hidden="true" className="block h-[5px] overflow-hidden rounded-full bg-deep/60">
      <span className="block h-full rounded-[inherit] bg-main" style={{ width: `${percent}%` }} />
    </span>
  );
}
