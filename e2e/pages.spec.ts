import { title } from "./screens";
import { expect, PASSWORD, test, watching } from "./viewer";

/** Every page once, with a picture of it. */
test("a new account, from signing up to the first title", async ({ page, viewer }) => {
  await page.context().clearCookies();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
  await viewer.picture("welcome");
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await viewer.picture("forgot-password");
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await viewer.picture("sign-in");

  await page.goto("/signup");
  await page.getByLabel("Name (optional)").fill("Alex");
  await page.getByLabel("Email").fill(`new-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await viewer.picture("sign-up");
  await page.getByRole("button", { name: "Create account" }).click();

  const codes = page.getByRole("dialog", { name: "Your recovery codes" });
  await expect(codes.getByRole("listitem")).toHaveCount(10);
  await viewer.picture("recovery-codes");
  // Leaving without saving them asks first
  await codes.getByRole("button", { name: "Done" }).click();
  const question = page.getByRole("dialog", { name: "Did you save your codes?" });
  await expect(question).toBeVisible();
  await viewer.picture("recovery-codes-not-saved");
  await question.getByRole("button", { name: "Go back" }).click();
  await expect(codes.getByRole("listitem")).toHaveCount(10);
  await codes.getByRole("button", { name: "Done" }).click();
  await question.getByRole("button", { name: "I saved them" }).click();

  const key = page.getByRole("dialog", { name: "Add your free TMDB key" });
  await expect(key).toBeVisible();
  await viewer.picture("first-key");
  await key.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByText("Your lists are empty")).toBeVisible();
  await viewer.picture("home-empty");
});

test("the pages of a full account", async ({ page, viewer }) => {
  await viewer.has("movie", 207);
  await viewer.has("tv", 105, watching([1, 3]));
  await viewer.has("tv", 101, { ...watching([1, 8]), rating: 8.5 });
  await viewer.has("tv", 102, watching([1, 6]));
  await viewer.has("tv", 103, watching([1, 10]));
  await viewer.has("tv", 104, { status: "watched", watchedEpisodes: [{ season: 1, ranges: [[1, 12]] }] });
  await viewer.has("movie", 201, { status: "watched", rating: 9, watchedEpisodes: [] });
  await viewer.has("movie", 206);
  const now = Date.now();
  await viewer.hears(
    { tmdbId: 102, title: "Foggy Harbor", message: 'Season 1, Episode 7 "The Map Room" is now available.', createdAt: new Date(now - 7_200_000) },
    { tmdbId: 101, title: "Northern Lights", message: 'Season 2, Episode 1 "Quiet Water" is now available.', createdAt: new Date(now - 90_000_000) }
  );

  await page.goto("/");
  await expect(page.getByRole("region", { name: "Next to watch" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Northern Lights" }).first()).toBeVisible();
  // A long name goes on in a second line instead of ending after one
  for (const name of await page.getByText(/^The Extraordinarily Long/).all()) {
    const isCut = await name.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
    expect.soft(isCut, "a long name is cut after one line").toBe(false);
  }
  await viewer.picture("home", true);

  await page.goto("/lists");
  await expect(page.getByRole("link", { name: /Foggy Harbor/ }).first()).toBeVisible();
  await viewer.picture("lists", true);

  await page.goto("/notifications");
  await expect(page.getByText("Foggy Harbor").first()).toBeVisible();
  await viewer.picture("notifications");

  await page.goto("/title/tv/101");
  await expect(page.getByText("8 of 24 watched")).toBeVisible();
  await viewer.picture("series", true);

  await page.goto("/title/movie/201");
  await expect(page.getByText("A Thousand Kites: Headwind")).toBeVisible();
  await viewer.picture("movie", true);

  await page.goto("/title/tv/105");
  await expect(page.getByText("3 of 20 watched")).toBeVisible();
  await viewer.picture("series-long-name", true);
  await page.goto("/title/movie/207");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await viewer.picture("movie-long-name");
});

test("an address that leads nowhere", async ({ page, viewer }) => {
  const answer = await page.goto("/no/such/page");
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("There is no page at this address");
  await viewer.picture("no-such-page");
  await page.getByRole("link", { name: "Open Home" }).click();
  await expect(page.getByText("Your lists are empty")).toBeVisible();
});

test("the open list of seasons can be read, and works with a press and with the keyboard", async ({ page, viewer }) => {
  const at = title(page);
  await viewer.has("tv", 106, watching([1, 6]));
  await at.open("tv", 106);
  await expect(at.seasons).toHaveText("Season 2");
  await viewer.canRead(at.seasons);

  await at.seasons.click();
  const options = page.getByRole("option");
  await expect(options).toHaveText([...[1, 2, 3, 4, 5, 6, 7, 8].map((number) => `Season ${number}`), "Specials"]);
  await viewer.picture("seasons-open");
  // Whatever is further down is scrolled to first
  for (const option of await options.all()) await viewer.canRead(option);
  // A mouse that comes in and moves on
  await at.season("Season 6").hover();
  await at.season("Season 7").hover();
  await viewer.canRead(at.season("Season 7"));
  await viewer.picture("seasons-one-pressed");

  await at.season("Season 7").click();
  await expect(options).toHaveCount(0);
  await expect(at.seasons).toHaveText("Season 7");
  await expect(at.episode(1)).toBeVisible();

  await at.seasons.press("Enter");
  await at.seasons.press("End");
  await expect(at.season("Specials")).toBeInViewport({ ratio: 1 });
  await viewer.picture("seasons-with-the-keyboard");
  await at.seasons.press("Enter");
  await expect(at.seasons).toHaveText("Specials");

  await at.seasons.click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(options).toHaveCount(0);
  await expect(at.seasons).toHaveText("Specials");
});

test("the search at the top finds a title and adds it", async ({ page, viewer }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("kite");
  await expect(page.getByText("Kite Season").first()).toBeVisible();
  await viewer.picture("search");
  await page.getByRole("button", { name: /^Add Kite Season/ }).click();
  await expect.poll(async () => (await viewer.saved(211))?.status).toBe("want_to_watch");
});

test("new recovery codes from the settings", async ({ page, viewer }) => {
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Recovery codes" })).toBeVisible();
  await viewer.picture("settings", true);
  await page.getByRole("button", { name: "Make new codes" }).click();
  const question = page.getByRole("dialog", { name: "Make new recovery codes?" });
  await question.getByLabel("Your password").fill(PASSWORD);
  await viewer.picture("new-codes-question");
  await question.getByRole("button", { name: "Make new codes" }).click();
  await expect(page.getByRole("dialog", { name: "Your recovery codes" }).getByRole("listitem")).toHaveCount(10);
});
