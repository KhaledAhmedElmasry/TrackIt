import { describe, expect, it } from "vitest";
import { airsWhen, dateTile, shortDate, timeAgo } from "@/lib/utils/dates";

const NOW = new Date(2026, 11, 29, 21, 30);

describe("Dates in words", () => {
  it.each([
    ["2026-12-28", "Today"],
    ["2026-12-29", "Today"],
    ["2026-12-30", "Tomorrow"],
    ["2027-01-02", "Saturday"],
    ["2027-01-05", "In 7 days"],
    ["2027-01-11", "In 13 days"],
  ])("%s airs: %s", (date, words) => {
    expect(airsWhen(date, NOW)).toBe(words);
  });

  it("a date as a tile and in a line", () => {
    expect(dateTile("2027-01-02")).toEqual({ month: "JAN", day: "02" });
    expect(shortDate("2027-01-02", NOW)).toBe("Jan 2");
    expect(shortDate("2015-01-02", NOW)).toBe("Jan 2, 2015");
    expect(shortDate("2028-03-01", NOW)).toBe("Mar 1, 2028");
  });

  const before = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
  it.each([
    [0, "Just now"],
    [1, "1 minute ago"],
    [59, "59 minutes ago"],
    [60, "1 hour ago"],
    [23 * 60, "23 hours ago"],
    [24 * 60, "Yesterday"],
    [6 * 24 * 60, "6 days ago"],
    [40 * 24 * 60, "Nov 19"],
  ])("%s minutes before is %s", (minutes, words) => {
    expect(timeAgo(before(minutes), NOW)).toBe(words);
  });
});
