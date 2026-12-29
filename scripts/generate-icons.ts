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

const SIZE = 256;
const { cut, bar, strip, knob, play } = MARK;
const color = (shape: { color: keyof typeof BRAND_COLORS }) => BRAND_COLORS[shape.color];

/** An iPhone and Android cut the corners themselves, so the mark is smaller there. */
function draw({ isRounded, scale }: { isRounded: boolean; scale: number }): string {
  const move = (SIZE * (1 - scale)) / 2;
  const tile = isRounded
    ? `<rect x="2" y="2" width="252" height="252" rx="58" stroke="${BRAND_COLORS.line}" stroke-width="3"`
    : `<rect width="${SIZE}" height="${SIZE}"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="512" height="512">` +
    `${tile} fill="${BRAND_COLORS.deep}"/><clipPath id="cut"><path clip-rule="evenodd" d="${cut}"/></clipPath>` +
    `<g transform="translate(${move} ${move}) scale(${scale})">` +
    `<g clip-path="url(#cut)"><path d="${bar.d}" fill="${color(bar)}"/><path d="${strip.d}" fill="${color(strip)}"/></g>` +
    `<path d="${knob.d}" fill="${color(knob)}"/>` +
    `<path d="${play.d}" fill="${color(play)}" stroke="${color(play)}" stroke-width="${play.line}" stroke-linejoin="round"/>` +
    `</g></svg>\n`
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

const rounded = draw({ isRounded: true, scale: 1 });
const full = draw({ isRounded: false, scale: 0.85 });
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
