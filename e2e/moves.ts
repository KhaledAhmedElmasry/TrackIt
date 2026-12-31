import type { Page } from "@playwright/test";

interface Moves {
  /** Each time that a page came in. */
  pages: Array<{ from: string; ms: number; title: string | null }>;
  /** Each time that the light mark went to another link. */
  marks: Array<{ x: number; y: number; ms: number }>;
}

declare global {
  interface Window {
    moves: Moves;
    held: Animation[];
  }
}

/** Writes down what moves from now on, and holds it half way until `letGo`. */
export const watchMoves = (page: Page) =>
  page.evaluate(() => {
    window.moves = { pages: [], marks: [] };
    window.held = [];
    const hold = (one: Animation, ms: number) => {
      one.pause();
      one.currentTime = ms / 4;
      window.held.push(one);
    };

    const { animate } = Element.prototype;
    Element.prototype.animate = function (frames, options) {
      const moving = animate.call(this, frames, options);
      const [{ translate }] = frames as Keyframe[];
      const { duration } = options as KeyframeAnimationOptions;
      const title = this.querySelector("h1")?.textContent ?? null;
      window.moves.pages.push({ from: String(translate), ms: Number(duration), title });
      hold(moving, Number(duration));
      return moving;
    };

    document.addEventListener("animationstart", ({ target, animationName }) => {
      if (animationName !== "glide-in" || !(target instanceof HTMLElement) || !target.checkVisibility()) return;
      const style = getComputedStyle(target);
      const ms = parseFloat(style.animationDuration) * 1000;
      const [x, y] = ["--from-x", "--from-y"].map((side) => parseFloat(style.getPropertyValue(side)));
      window.moves.marks.push({ x, y, ms });
      for (const one of target.getAnimations()) if (one instanceof CSSAnimation) hold(one, ms);
    });
  });

export const movesOf = (page: Page) => page.evaluate(() => window.moves);

export const letGo = (page: Page) => page.evaluate(() => window.held.splice(0).forEach((one) => one.play()));
