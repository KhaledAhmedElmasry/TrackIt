/**
 * Makes the icons of the site from its mark in components/brand/mark.ts.
 *
 *   node scripts/generate-icons.ts
 *
 * - icon.svg          rounded, for the browser tab and the installed app
 * - icon-maskable.svg up to the edges, for Android's own shapes and for the iPhone
 *
 * Uses sharp, which ships with Next.js.
 */

import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { MARK } from "../components/brand/mark.ts";
import { BRAND_COLORS } from "../lib/brand.ts";

const { size, tile, shapes } = MARK;

/** An iPhone and Android cut the corners themselves, so the mark is smaller there. */
function draw({ corner, scale }: { corner: number; scale: number }): string {
  const move = (size * (1 - scale)) / 2;
  const paths = shapes.map(({ d, color }) => `<path d="${d}" fill="${BRAND_COLORS[color]}"/>`).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="512" height="512">` +
    `<rect width="${size}" height="${size}" rx="${corner}" fill="${BRAND_COLORS[tile]}"/>` +
    `<g transform="translate(${move} ${move}) scale(${scale})">${paths}</g></svg>\n`
  );
}

/** One PNG inside the old icon format, for browsers that ask for /favicon.ico. */
function toIco(png: Buffer, pixels: number): Buffer {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head.writeUInt8(pixels, 6);
  head.writeUInt8(pixels, 7);
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(head.length, 18);
  return Buffer.concat([head, png]);
}

const rounded = draw({ corner: size * 0.24, scale: 1 });
const full = draw({ corner: 0, scale: 0.8 });
const png = (svg: string, pixels: number) =>
  sharp(Buffer.from(svg), { density: 384 }).resize(pixels, pixels).png().toBuffer();

writeFileSync("public/icons/icon.svg", rounded);
writeFileSync("public/icons/icon-maskable.svg", full);
writeFileSync("public/icons/icon-192.png", await png(rounded, 192));
writeFileSync("public/icons/icon-512.png", await png(rounded, 512));
writeFileSync("public/icons/icon-maskable-192.png", await png(full, 192));
writeFileSync("public/icons/icon-maskable-512.png", await png(full, 512));
writeFileSync("public/icons/apple-touch-icon.png", await png(full, 180));
writeFileSync("public/favicon.png", await png(rounded, 32));
writeFileSync("app/favicon.ico", toIco(await png(rounded, 48), 48));
