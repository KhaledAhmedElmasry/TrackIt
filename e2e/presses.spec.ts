import { home, notSaved, signOut, title } from "./screens";
import { expect, test, watching, watchEpisode } from "./viewer";

const TWELVE_BELLS = 104;
const TIN_HARVEST = 103;
const NORTHERN_LIGHTS = 101;
const SALT_ROAD = 206;

const isOn = (on: boolean) => ["aria-pressed", String(on)] as const;

test.describe("the last episode of a finished series", () => {
  test("on Home, the series leaves and no episode 13 comes", async ({ page, viewer }) => {
    await viewer.has("tv", TWELVE_BELLS, watching([1, 11]));
    const at = home(page);
    await at.open();
    const series = at.series("Twelve Bells");
    await expect(series.next("S01 E12")).toBeVisible();
    await viewer.picture("home-before-the-last-episode");

    await viewer.site({ method: "PUT", wait: 1500 });
    await series.markWatched.click();
    await expect(series.box).toHaveCount(0, { timeout: 1000 });
    await viewer.settles();
    await viewer.expectWatched(TWELVE_BELLS, [1, 12]);
    expect((await viewer.saved(TWELVE_BELLS))?.status).toBe("watched");

    await page.reload();
    await expect(at.nothingInProgress).toBeVisible();
    await expect(series.box).toHaveCount(0);
    await viewer.picture("home-after-the-last-episode");
  });

  test("on its page, nothing is left to watch", async ({ page, viewer }) => {
    await viewer.has("tv", TWELVE_BELLS, watching([1, 11]));
    const at = title(page);
    await at.open("tv", TWELVE_BELLS);
    await viewer.site({ method: "PUT", wait: 1500 });
    await at.episode(12).click();
    await expect(at.episode(12)).toHaveAttribute(...isOn(true), { timeout: 1000 });
    await expect(at.count(12, 12)).toBeVisible({ timeout: 1000 });
    await expect(at.nothingLeft).toBeVisible();
    await expect(at.episode(13)).toHaveCount(0);
    await viewer.settles();
    await viewer.expectWatched(TWELVE_BELLS, [1, 12]);
    await viewer.picture("series-finished", true);
  });
});

test("marks for episodes that do not exist change nothing on the pages", async ({ page, viewer }) => {
  await viewer.has("tv", TWELVE_BELLS, watching([1, 15]));
  await viewer.has("tv", TIN_HARVEST, watching([1, 10], [13, 15]));
  await home(page).open();
  const series = home(page).series("Tin Harvest");
  await expect(series.next("S01 E11")).toBeVisible();
  await expect(series.count(10, 12)).toBeVisible();
  await expect(home(page).series("Twelve Bells").box).toHaveCount(0);

  await series.markWatched.click();
  await expect(series.next("S01 E12")).toBeVisible();
  // Two presses within 400 ms are one double press
  await page.waitForTimeout(500);
  await series.markWatched.click();
  await expect(series.box).toHaveCount(0);
  await viewer.settles();

  const at = title(page);
  await at.open("tv", TWELVE_BELLS);
  await expect(at.count(12, 12)).toBeVisible();
  await expect(at.seasonCount(12, 12)).toBeVisible();
});

test.describe("a press and an immediate refresh", () => {
  for (const [when, rule] of [
    ["on a slow site", { method: "PUT", wait: 2500 }],
    ["when the site never hears of the press", { method: "PUT", cut: "before", times: 1 }],
    ["when the answer of the site gets lost", { method: "PUT", cut: "after", times: 1 }],
  ] as const) {
    test(when, async ({ page, viewer }) => {
      await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
      const seen = await watchEpisode(page, 4);
      const at = title(page);
      await at.open("tv", TWELVE_BELLS);
      await expect(at.episode(4)).toHaveAttribute(...isOn(false));

      await viewer.site(rule);
      await at.episode(4).click();
      await page.reload();
      await expect(at.episode(4)).toHaveAttribute(...isOn(true));
      await viewer.settles();
      await viewer.expectWatched(TWELVE_BELLS, [1, 4]);
      await page.waitForTimeout(1000);
      expect(await seen(), "the mark never blinked after the refresh").toEqual(["true"]);
    });
  }
});

test.describe("quick presses", () => {
  test("the last press on an episode counts", async ({ page, viewer }) => {
    await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
    const at = title(page);
    await at.open("tv", TWELVE_BELLS);
    await viewer.site({ method: "PUT", wait: 700 });
    await at.episode(4).dblclick();
    await expect(at.episode(4)).toHaveAttribute(...isOn(false));
    for (const episode of [4, 5, 6, 5]) await at.episode(episode).click();
    await viewer.settles();
    for (const [episode, on] of [[4, true], [5, false], [6, true]] as const) {
      await expect(at.episode(episode)).toHaveAttribute(...isOn(on));
    }
    await viewer.expectWatched(TWELVE_BELLS, [1, 4], [6, 6]);
  });

  test("a double press on Home marks one episode", async ({ page, viewer }) => {
    await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
    await home(page).open();
    const series = home(page).series("Twelve Bells");
    await viewer.site({ method: "PUT", wait: 700 });
    await series.markWatched.dblclick();
    await expect(series.next("S01 E05")).toBeVisible();
    await viewer.settles();
    await viewer.expectWatched(TWELVE_BELLS, [1, 4]);
  });
});

test.describe("when the site fails", () => {
  test("twice, the press is sent again", async ({ page, viewer }) => {
    await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
    const at = title(page);
    await at.open("tv", TWELVE_BELLS);
    await viewer.site({ method: "PUT", status: 500, times: 2 });
    await at.episode(4).click();
    await expect(at.episode(4)).toHaveAttribute(...isOn(true), { timeout: 1000 });
    await viewer.settles();
    await viewer.expectWatched(TWELVE_BELLS, [1, 4]);
    await expect(notSaved(page)).toHaveCount(0);
  });

  for (const [how, rule] of [
    ["with every answer", { method: "PUT", status: 500 }],
    ["because there is no connection", { method: "PUT", cut: "before" }],
  ] as const) {
    test(`${how}, the mark goes back and a message says so`, async ({ page, viewer }) => {
      await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
      const at = title(page);
      await at.open("tv", TWELVE_BELLS);
      await viewer.site(rule);
      await at.episode(4).click();
      await expect(at.episode(4)).toHaveAttribute(...isOn(true), { timeout: 1000 });
      await expect(notSaved(page)).toBeVisible();
      await expect(at.episode(4)).toHaveAttribute(...isOn(false));
      await viewer.expectWatched(TWELVE_BELLS, [1, 3]);
      if (how === "with every answer") await viewer.picture("press-not-saved");
    });
  }
});

test("two titles pressed one after the other are both saved", async ({ page, viewer }) => {
  await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
  await viewer.has("tv", TIN_HARVEST, watching([1, 5]));
  const at = home(page);
  await at.open();
  await viewer.site({ method: "PUT", wait: 1000 });
  await at.series("Twelve Bells").markWatched.click();
  await at.series("Tin Harvest").markWatched.click();
  await expect(at.series("Twelve Bells").next("S01 E05")).toBeVisible({ timeout: 900 });
  await expect(at.series("Tin Harvest").next("S01 E07")).toBeVisible({ timeout: 900 });
  await viewer.settles();
  await viewer.expectWatched(TWELVE_BELLS, [1, 4]);
  await viewer.expectWatched(TIN_HARVEST, [1, 6]);
});

test("signing out saves the presses that wait, and leaves nothing for the next viewer", async ({ page, viewer }) => {
  await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
  const at = title(page);
  await at.open("tv", TWELVE_BELLS);
  await expect(at.episode(4)).toBeVisible();
  await viewer.site({ method: "PUT", wait: 1000 });
  await at.episode(4).click();
  await at.episode(7).click();
  await page.locator('a[href="/profile"]:visible').first().click();
  await signOut(page);
  await viewer.expectWatched(TWELVE_BELLS, [1, 4], [7, 7]);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  await viewer.signUp();
  await viewer.has("tv", TWELVE_BELLS, watching([1, 1]));
  await at.open("tv", TWELVE_BELLS);
  await expect(at.episode(1)).toHaveAttribute(...isOn(true));
  await expect(at.episode(4)).toHaveAttribute(...isOn(false));
  await expect(at.episode(7)).toHaveAttribute(...isOn(false));
});

test("every button of a series once, on a slow site", async ({ page, viewer }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await viewer.site({ method: "write", wait: 600 });
  const at = title(page);
  await at.open("tv", NORTHERN_LIGHTS);
  await viewer.picture("series-not-on-the-lists");
  // On this site an answer takes 600 ms, so a button that waits for it is caught
  const atOnce = { timeout: 500 };

  await at.add.click();
  await expect(at.notOnLists).toHaveCount(0, atOnce);
  await at.markSeason.click();
  await expect(at.seasonCount(8, 8)).toBeVisible(atOnce);
  await expect(at.count(8, 24)).toBeVisible(atOnce);
  await viewer.settles();
  expect((await viewer.saved(NORTHERN_LIGHTS))?.watchedEpisodes).toEqual([{ season: 1, ranges: [[1, 8]] }]);

  if (!viewer.isPhone) {
    await at.season(2).click();
    await at.upToHere.nth(1).click();
    await expect(at.count(11, 24)).toBeVisible(atOnce);
  }

  await at.rate("8.5");
  await expect(at.rating("8.5")).toBeVisible(atOnce);
  await expect(at.notify).toHaveAttribute("aria-checked", "true");
  await at.notify.click();
  await expect(at.notify).toHaveAttribute("aria-checked", "false", atOnce);
  for (const name of ["On hold", "Dropped"]) {
    await at.status(name).click();
    await expect(at.status(name)).toHaveAttribute(...isOn(true), atOnce);
  }
  await viewer.settles();
  expect(await viewer.saved(NORTHERN_LIGHTS)).toMatchObject({ rating: 8.5, notify: false, override: "dropped" });
  await viewer.picture("series-with-everything-set", true);

  await at.remove.click();
  await expect(at.notOnLists).toBeVisible(atOnce);
  await viewer.settles();
  expect(await viewer.saved(NORTHERN_LIGHTS)).toBeNull();
});

test("a movie is marked and unmarked at once", async ({ page, viewer }) => {
  await viewer.site({ method: "write", wait: 600 });
  const at = title(page);
  await at.open("movie", SALT_ROAD);
  await at.markWatched.click();
  await expect(at.markUnwatched).toBeVisible({ timeout: 500 });
  await viewer.settles();
  expect((await viewer.saved(SALT_ROAD))?.status).toBe("watched");
  await viewer.picture("movie-watched");
  await at.markUnwatched.click();
  await expect(at.markWatched).toBeVisible({ timeout: 500 });
  await viewer.settles();
  expect((await viewer.saved(SALT_ROAD))?.status).toBe("want_to_watch");
});

test("two open tabs show the same marks after a refresh", async ({ page, viewer }) => {
  await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
  const other = await page.context().newPage();
  await title(page).open("tv", TWELVE_BELLS);
  await title(other).open("tv", TWELVE_BELLS);
  await title(page).episode(4).click();
  await title(other).episode(5).click();
  await viewer.settles();
  await viewer.expectWatched(TWELVE_BELLS, [1, 5]);
  for (const tab of [page, other]) {
    await tab.reload();
    await expect(title(tab).count(5, 12)).toBeVisible();
  }
});
