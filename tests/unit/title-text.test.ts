import { expect, it } from "vitest";
import { describeTitle } from "@/lib/utils/title-text";

it.each([
  ["movie", "2008", "Movie, 2008"],
  ["tv", "2015 - 2019", "Series, 2015 to 2019"],
  ["tv", "2015 - ", "Series, since 2015"],
  ["tv", "2015 - 2015", "Series, 2015"],
  ["tv", "TBA", "Series"],
  ["movie", "", "Movie"],
  ["movie", undefined, "Movie"],
] as const)("a %s from %j is %j", (mediaType, yearRange, text) => {
  expect(describeTitle(mediaType, yearRange)).toBe(text);
});
