/** The name of the site. Everything that a visitor reads takes it from here. */
export const BRAND = {
  name: "Trackema",
  description: "Track every movie and episode you watch, keep a watchlist and see when new episodes air.",
  /** The license asks every site that runs this code to offer it. A changed copy has to point at its own code. */
  source: "https://github.com/KhaledAhmedElmasry/TrackIt",
} as const;

/** Parts of the palette for places that can not read CSS, such as the manifest and emails. */
export const BRAND_COLORS = {
  deep: "#0c1220",
  background: "#131b2b",
  surface: "#1b2942",
  line: "#2f4a63",
  text: "#cfeae0",
  main: "#15d8b3",
  blue: "#2e6fa0",
  info: "#49a4bb",
} as const;
