// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { describe, expect, it, test } from "vitest";
import { BRAND_COLORS } from "@/lib/brand";
import { strayColors } from "./stray-colors";

const TOKENS = "app/styles/tokens.css";
const tokens = new Map(
  [...readFileSync(TOKENS, "utf8").matchAll(/--color-([a-z]+):\s*(#[0-9a-f]{6})/g)].map(([, name, hex]) => [name, hex])
);

/** Screens that still wear the old design. Only take names away from here. */
const STILL_OLD: string[] = [
  "app/(auth)/forgot-password/page.tsx",
  "app/(auth)/login/page.tsx",
  "app/(auth)/reset-password/page.tsx",
  "app/(auth)/signup/page.tsx",
  "app/(auth)/verify-email/page.tsx",
  "app/(main)/lists/page.tsx",
  "app/(main)/notifications/page.tsx",
  "app/(main)/page.tsx",
  "app/(main)/profile/page.tsx",
  "app/(main)/recommendations/page.tsx",
  "app/(main)/title/[type]/[id]/page.tsx",
  "components/title/title-detail-client.tsx",
];

describe("Finding colors that bypass the palette", () => {
  it.each([
    ["color: #ff0000;", "#ff0000"],
    ['className="bg-[#abc]"', "#abc"],
    ["background: rgb(1 2 3);", "rgb("],
    ["border-color: oklch(0.7 0.1 200);", "oklch("],
    ['<path fill="white" />', 'fill="white"'],
    ['className="bg-white"', "bg-white"],
    ['className="hover:text-red-500"', "text-red-500"],
    ['className="border-plum-line"', "border-plum-line"],
    ['className="bg-ink/70"', "bg-ink"],
  ])("%s is caught", (source, color) => {
    expect(strayColors(source)).toEqual([color]);
  });

  it.each([
    "color: var(--color-main);",
    '<path fill="none" stroke="currentColor" />',
    'className="bg-surface text-text border-line/50 text-blue text-danger"',
    'className="text-lg text-center border-2 bg-deep/75"',
    '<a href="#/movies">',
  ])("%s is allowed", (source) => {
    expect(strayColors(source)).toEqual([]);
  });
});

test("no screen uses a color outside the palette", () => {
  const files = globSync("{app,components,lib}/**/*.{ts,tsx,css}")
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file !== TOKENS && file !== "lib/brand.ts");
  expect(files.length).toBeGreaterThan(50);

  const old = files.filter((file) => strayColors(readFileSync(file, "utf8")).length > 0);
  expect(old.sort()).toEqual([...STILL_OLD].sort());
});

test("the colors for the manifest and the emails are the ones of the palette", () => {
  for (const [name, hex] of Object.entries(BRAND_COLORS)) expect([name, hex]).toEqual([name, tokens.get(name)]);
});

describe("Reading the colors", () => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (front: string, back: string) => {
    const [dark, bright] = [light(tokens.get(front)!), light(tokens.get(back)!)].sort((a, b) => a - b);
    return (bright + 0.05) / (dark + 0.05);
  };
  const pairs = (fronts: string[], backs: string[]) => fronts.flatMap((front) => backs.map((back) => [front, back]));

  const TEXT = [
    ...pairs(["text", "main", "warning", "danger"], ["deep", "background", "surface", "raised"]),
    // On a raised place small text has to be `text`, because `info` is too close to it
    ...pairs(["info"], ["deep", "background", "surface"]),
    ["deep", "main"],
    ["deep", "text"],
  ];
  it.each(TEXT)("small text in %s on %s", (front, back) => {
    expect(contrast(front, back)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(pairs(["muted", "info"], ["deep", "background", "surface", "raised"]))("an icon in %s on %s", (front, back) => {
    expect(contrast(front, back)).toBeGreaterThanOrEqual(3);
  });
});
