/**
 * The mark of the site: a plain T on a tile, until its logo is chosen.
 *
 * The menu draws it, and scripts/generate-icons.ts makes the icons from it, so a new
 * logo is changed here and nowhere else.
 */
export const MARK = {
  size: 64,
  tile: "main",
  shapes: [{ d: "M16 15H48A4 4 0 0 1 48 25H37V47A5 5 0 0 1 27 47V25H16A4 4 0 0 1 16 15Z", color: "deep" }],
} as const;
