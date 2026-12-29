import { MOVIES, SERIES } from "./titles";

const SHAPES = [
  `<circle cx="250" cy="130" r="64" fill="#cfeae0"/><path d="M0 330L110 190 200 300 280 220 342 320V513H0Z" fill="#2e6fa0"/>`,
  `<circle cx="100" cy="170" r="80" fill="#15d8b3"/><path d="M0 350q85-60 171 0t171 0V513H0Z" fill="#49a4bb"/>`,
  `<path d="M60 90l130-30 70 150-120 80z" fill="#49a4bb"/><path d="M0 360q85 50 171 0t171 0V513H0Z" fill="#2f39a9"/>`,
];

/** A drawing instead of a poster from TMDB, so no picture has to come from outside. */
export function drawPicture(address: string): string {
  const [, kind, id] = /(tv|movie)(\d+)\.svg$/.exec(address) ?? [];
  const name = (kind === "tv" ? SERIES : MOVIES)[Number(id)]?.name ?? "";
  const words = name.split(" ").map((word, index) => `<text x="24" y="${390 + index * 34}">${word}</text>`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 342 513" width="342" height="513" preserveAspectRatio="xMidYMid slice">` +
    `<rect width="342" height="513" fill="#24364f"/>${SHAPES[Number(id) % SHAPES.length]}` +
    `<g font-family="sans-serif" font-weight="700" font-size="30" fill="#cfeae0">${words.join("")}</g></svg>`
  );
}
