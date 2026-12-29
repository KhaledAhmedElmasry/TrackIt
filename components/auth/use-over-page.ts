import { useCallback, useEffect, useEffectEvent, useRef } from "react";

const MARK = "isOverThePage";
const isMarked = () => Boolean(window.history.state?.[MARK]);

/** A step for the back button to take, so that it does not take the page away. */
const addStep = () => {
  if (!isMarked()) window.history.pushState({ [MARK]: true }, "");
};

interface OverPage {
  /** The back button of the browser was pressed. Says whether it may close. */
  onBack: () => boolean;
  /** The browser asks before the tab closes or loads again. */
  isUnsaved: boolean;
}

/**
 * For something that lies over the page and must not get lost with it. Gives a way to
 * leave, which first takes back the step that was added to the browser's history.
 */
export function useOverPage({ onBack, isUnsaved }: OverPage) {
  const isLeaving = useRef(false);
  const goBack = useEffectEvent(onBack);

  useEffect(() => {
    const page = window.location.href;
    const pressedBack = () => {
      // More than one step back is another page, and nothing can stop that
      if (isLeaving.current || window.location.href !== page) return;
      if (!goBack()) addStep();
    };
    addStep();
    window.addEventListener("popstate", pressedBack);
    return () => window.removeEventListener("popstate", pressedBack);
  }, []);

  useEffect(() => {
    if (!isUnsaved) return;
    const askFirst = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", askFirst);
    return () => window.removeEventListener("beforeunload", askFirst);
  }, [isUnsaved]);

  return useCallback((then: () => void) => {
    if (isLeaving.current) return;
    if (!isMarked()) return then();
    isLeaving.current = true;
    window.addEventListener("popstate", () => then(), { once: true });
    window.history.back();
  }, []);
}
