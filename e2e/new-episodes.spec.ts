import { expect, test, watching } from "./viewer";

const FOGGY_HARBOR = 102;

test("a new episode comes from TMDB to the bell, and its next one to Coming soon", async ({ page, viewer }) => {
  await viewer.has("tv", FOGGY_HARBOR, {
    ...watching([1, 10]),
    lastSeenAiredEpisode: { seasonNumber: 2, episodeNumber: 7 },
  });
  // Opening Home is enough. Nobody runs the daily check here
  await page.goto("/");
  const soon = page.getByRole("region", { name: "Coming soon" });
  await expect(soon.getByRole("link", { name: /Foggy Harbor.*Season 2, episode 9/ })).toBeVisible();

  await expect(async () => {
    await page.goto("/notifications");
    await expect(page.getByText('Season 2, Episode 8 "Quiet Water" is now available.')).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Notifications, 1 new" })).toBeVisible();
});
