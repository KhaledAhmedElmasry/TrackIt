import { title } from "./screens";
import { expect, test, watching } from "./viewer";

const TWELVE_BELLS = 104;

test("an old copy for offline use never hides a newer mark", async ({ page, viewer, browserName }) => {
  test.skip(browserName === "webkit", "Playwright can't look into the service worker of Safari");
  await viewer.has("tv", TWELVE_BELLS, watching([1, 3]));
  const at = title(page);
  await at.open("tv", TWELVE_BELLS);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  // The second visit goes through the service worker, which keeps a copy with 3 episodes
  await page.reload();
  await expect(at.count(3, 12)).toBeVisible();
  await at.episode(4).click();
  await viewer.settles();

  await viewer.site({ cut: "before" });
  await page.reload();
  await expect(at.count(4, 12)).toBeVisible();
  await expect(at.episode(4)).toHaveAttribute("aria-pressed", "true");
  await viewer.picture("offline");
});
