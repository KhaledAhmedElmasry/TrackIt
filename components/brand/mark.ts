/**
 * The mark: a T made of a film strip, with a resume bar and a play button. It is the pair
 * of Forgaya's F, on the same grid of 256.
 *
 * No React, so scripts/generate-icons.ts makes the icons from the same drawing.
 */
import type { BRAND_COLORS } from "../../lib/brand.ts";

type Shape = { d: string; color: keyof typeof BRAND_COLORS; line?: number };
const shape = <S extends Shape>(drawn: S) => drawn;

/** Three holes of the film strip, and room around the end of the resume bar. */
const HOLES = [102, 136, 170]
  .map((top) => `M104 ${top}h8a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6Z`)
  .join("");
const KNOB_ROOM = "M141 65a27 27 0 1 0 54 0a27 27 0 1 0-54 0Z";

export const MARK = {
  /** What there is of the grid around the mark alone. */
  viewBox: { x: 22, y: 32, width: 212, height: 184 },
  /** With the even-odd rule: everything but the holes. */
  cut: `M0 0H256V256H0Z${HOLES}${KNOB_ROOM}`,
  bar: shape({ d: "M168 50H209A15 15 0 0 1 209 80H168Z", color: "blue" }),
  strip: shape({
    d: "M47 50H168V80H130V190A16 16 0 0 1 114 206H102A16 16 0 0 1 86 190V80H47A15 15 0 0 1 47 50Z",
    color: "text",
  }),
  knob: shape({ d: "M149 65a19 19 0 1 0 38 0a19 19 0 1 0-38 0Z", color: "main" }),
  /** The line around it is as wide as this, to round its corners. */
  play: shape({ d: "M160 118.1L210.8 146L160 173.9Z", color: "main", line: 11.5 }),
};
