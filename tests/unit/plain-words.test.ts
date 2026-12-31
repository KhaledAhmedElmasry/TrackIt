// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { describe, expect, it, test, vi } from "vitest";
import { AuthenticationError, handleApiError, WrongPasswordError } from "@/lib/errors/app-error";

const words = async (cause: unknown) => (await handleApiError(cause).json()).error.message;

describe("What the site says when something goes wrong", () => {
  it.each([
    ["nobody is signed in", new AuthenticationError(), "Please sign in first."],
    ["a password is wrong", new WrongPasswordError(), "This password is not right."],
  ])("when %s", async (_, cause, message) => {
    expect(await words(cause)).toBe(message);
  });

  it("says what to do after a fault of its own, and nothing about the program", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await words(new Error("ECONNRESET 10.0.0.1"))).toBe(
      "Something went wrong here. Please try again in a moment."
    );
  });
});

/** The rest is only read in the logs of the server. */
const FOR_VIEWERS = "{app,components,lib}/**/*.{ts,tsx}";
/** Words between quotes or tags. Comments are not read by a viewer. */
const readByViewers = (file: string) =>
  readFileSync(file, "utf8")
    .replaceAll(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
    .match(/"[^"\n]{3,}"|`[^`]{3,}`|>[^<>{}]{3,}</g)
    ?.join("\n") ?? "";

test.each([
  [
    "words of a program",
    /\b(can not be|unexpected error|HTTP|Invalid|aborted|Authentication required|rate limit|must not exceed|token format)\b/,
  ],
  ["empty sales words", /\b(unleash|elevate|supercharge|seamless|next-gen|delve|effortless|empower)/i],
])("no screen has %s", (_, banned) => {
  const files = globSync(FOR_VIEWERS).filter((file) => !/env\.schema|crypto|encryption|mongodb|cron-secret/.test(file));
  expect(files.length).toBeGreaterThan(100);
  const found = files.flatMap((file) => {
    const word = banned.exec(readByViewers(file));
    return word ? [`${file}: ${word[0]}`] : [];
  });
  expect(found).toEqual([]);
});
