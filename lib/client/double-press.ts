"use client";

import { useRef } from "react";

const DOUBLE_PRESS_MS = 400;

/**
 * For a button that means the next thing right after it was pressed, such as "Mark
 * watched" for the next episode. The second half of a double press does nothing. `button`
 * tells the buttons of a page apart, so quick presses on two of them both count.
 */
export function useSinglePress(): (button: string | number, press: () => void) => void {
  const last = useRef<{ button: string | number; at: number } | null>(null);
  return (button, press) => {
    const now = performance.now();
    if (last.current?.button === button && now - last.current.at < DOUBLE_PRESS_MS) return;
    last.current = { button, at: now };
    press();
  };
}
