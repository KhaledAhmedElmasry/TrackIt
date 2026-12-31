// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

/** Which screens use something, by a pattern in their code. */
const using = (pattern: RegExp) => {
  const files = globSync("{app,components}/**/*.tsx").map((file) => file.replaceAll("\\", "/"));
  expect(files.length).toBeGreaterThan(50);
  return files.filter((file) => pattern.test(readFileSync(file, "utf8"))).sort();
};

test("every screen takes its letter sizes from the look, and makes up none", () => {
  expect(using(/\btext-(\[[\d.]+(px|rem|em)\]|xs|xl|\dxl)/)).toEqual([]);
});

test("every screen moves as feel.css says, and has no speed of its own", () => {
  expect(using(/\b(duration|ease|delay)-\[/)).toEqual([]);
  // Whatever gives way under a press does it by `presses` or `presses-little`
  expect(using(/active:scale/)).toEqual([]);
});

test("no words stand all in capitals", () => {
  expect(using(/\buppercase\b/)).toEqual([]);
});

test("the main color is only for the main button, a switch that is on, and progress", () => {
  expect(using(/\b(text|border|outline|ring)-main\b/)).toEqual([]);
  expect(using(/\bbg-main\b/)).toEqual(["components/ui/marks.tsx"]);
});

test("nothing glows behind a page", () => {
  expect(using(/\bglow\b/)).toEqual([]);
});
