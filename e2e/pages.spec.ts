import { home, searchBox, title } from "./screens";
import { letGo, movesOf, watchMoves } from "./moves";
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

  await page.goto("/coming-soon");
  await expect(page.getByRole("link", { name: /Foggy Harbor/ })).toBeVisible();
  await viewer.picture("coming-soon", true);

  await page.goto("/notifications");
  await expect(page.getByText("Foggy Harbor").first()).toBeVisible();
  await viewer.picture("notifications");

  await page.goto("/title/tv/101");
  await expect(title(page).count(8, 24)).toBeVisible();
  await viewer.picture("series", true);

  await page.goto("/title/movie/201");
  await expect(page.getByText("A Thousand Kites: Headwind")).toBeVisible();
  await viewer.picture("movie", true);

  await page.goto("/title/tv/105");
  await expect(title(page).count(3, 20)).toBeVisible();
  await viewer.picture("series-long-name", true);
  await page.goto("/title/movie/207");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await viewer.picture("movie-long-name");
});

test("the pages while there is nothing on them", async ({ page, viewer }) => {
  await page.goto("/lists");
  await expect(page.getByText("Nothing in Watching yet")).toBeVisible();
  await viewer.picture("lists-empty");
  await page.goto("/coming-soon");
  await expect(page.getByText("No new episodes have a date yet")).toBeVisible();
  await viewer.picture("coming-soon-empty");
  await page.goto("/notifications");
  await expect(page.getByText("Nothing new")).toBeVisible();
  await viewer.picture("notifications-empty");
  await page.goto("/search");
  await expect(page.getByText("What are you looking for?")).toBeVisible();
  await viewer.picture("search-empty");
  await page.getByRole("searchbox").fill("zzz");
  await expect(page.getByText("Nothing found for “zzz”")).toBeVisible();
  await viewer.picture("search-nothing");

  // A title that is on no list, and one that TMDB does not have
  await page.goto("/title/tv/101");
  await expect(title(page).add).toBeVisible();
  await expect(title(page).episode(1)).toBeVisible();
  await viewer.picture("series-new", true);
  await page.goto("/title/movie/206");
  await expect(title(page).add).toBeVisible();
  await viewer.picture("movie-new");
  await page.goto("/title/tv/abc");
  await expect(page.getByRole("main").getByText("There is no such title")).toBeVisible();
  await viewer.picture("no-such-title");
});

test("the pages when the site is silent, and for somebody who is not signed in", async ({ page, viewer }) => {
  await viewer.site({ method: "GET", path: "/api/tracking", status: 500 });
  await page.goto("/lists");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await viewer.picture("lists-problem");
  await viewer.site();

  await page.context().clearCookies();
  for (const [address, words, name] of [
    ["/lists", "Sign in first", "lists-signed-out"],
    ["/coming-soon", "Sign in first", "coming-soon-signed-out"],
    ["/search", "Sign in to search", "search-signed-out"],
    ["/notifications", "Sign in first", "notifications-signed-out"],
    ["/title/tv/101", "Sign in to open titles", "series-signed-out"],
    ["/profile", "You are not signed in", "settings-signed-out"],
  ] as const) {
    await page.goto(address);
    await expect(page.getByText(words)).toBeVisible();
    await viewer.picture(name);
  }
  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await viewer.picture("reset-password");
  await page.goto("/verify-email");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await viewer.picture("verify-email");
});

test("the large cards on Home slide, and the one in the middle can be marked", async ({ page, viewer }) => {
  await viewer.has("tv", 101, watching([1, 3]));
  await viewer.has("tv", 104, watching([1, 5]));
  await page.goto("/");
  const show = page.getByRole("button", { name: /^Show / });
  await expect(show).toHaveCount(1);
  const other = (await show.getAttribute("aria-label"))!.replace("Show ", "");
  if (page.viewportSize()!.width < 768) await home(page).show(other);
  else {
    // On the edge that looks in, as a viewer does. click() slides the row itself to reach the
    // middle of the button, and then finds the button of the other card in its place
    const edge = (await show.boundingBox())!;
    await page.mouse.click(edge.x + 30, edge.y + edge.height / 2);
    // A picture that arrives now changes the row, and must not send it back
    await page.getByRole("region", { name: "Next to watch" }).evaluate(async (region) => {
      for (let frame = 0; frame < 12; frame++) {
        region.querySelectorAll("li").forEach((card) => (card.style.paddingBottom = `${frame % 2}px`));
        await new Promise(requestAnimationFrame);
      }
    });
  }
  await expect(page.getByRole("button", { name: `Show ${other}` })).toHaveCount(0);
  const card = page.getByRole("region", { name: "Next to watch" }).getByRole("listitem").filter({ hasText: other });
  await expect(card).toBeInViewport({ ratio: 0.9 });
  await viewer.picture("home-second-card");
  await card.getByRole("button", { name: "Mark as watched" }).click();
  await viewer.settles();
  const [number, last] = other === "Northern Lights" ? [101, 4] : [104, 6];
  await viewer.expectWatched(number, [1, last]);
  // It stays where it was pressed
  await expect(card).toBeInViewport({ ratio: 0.9 });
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
  await (await searchBox(page)).fill("kite");
  await expect(page.getByText("Kite Season").first()).toBeVisible();
  await viewer.picture("search");
  await page.getByRole("button", { name: /^Add Kite Season/ }).click();
  await expect.poll(async () => (await viewer.saved(211))?.status).toBe("want_to_watch");
});

test("the settings: one block, a new name and new recovery codes", async ({ page, viewer }) => {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Change name" }).click();
  await page.getByLabel("Your name").fill("Alex");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Your name is saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Alex", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recovery codes" })).toBeVisible();
  await expect(page.getByText(/ends with/)).toBeVisible();
  await viewer.picture("settings", true);
  // Whatever can be pressed ends on one line at the right, and the main ones are equally wide
  const places = await page.locator("[data-action]").evaluateAll((all) =>
    all.map((action) => {
      const button = action.querySelector("button.raised")?.getBoundingClientRect();
      const words = action.parentElement!.firstElementChild!.getBoundingClientRect();
      const { left, right } = action.getBoundingClientRect();
      return { right: Math.round(right), room: Math.round(left - words.right), width: button && Math.round(button.width) };
    })
  );
  expect(new Set(places.map(({ right }) => right)).size).toBe(1);
  expect(new Set(places.flatMap(({ width }) => width ?? [])).size).toBe(1);
  expect(Math.min(...places.map(({ room }) => room))).toBeGreaterThanOrEqual(12);
  // Rows of one part stand equally far from each other
  const gaps = await page.getByRole("region", { name: "Your account" }).evaluate((part) => {
    const rows = [...part.querySelectorAll("section")].map((row) => row.firstElementChild!.getBoundingClientRect());
    return rows.slice(1).map((row, at) => Math.round(row.top - rows[at].bottom));
  });
  expect(new Set(gaps).size).toBe(1);
  // Words on a button stay on one line
  for (const button of await page.locator("[data-action] button:visible").all()) {
    expect((await button.boundingBox())!.height).toBeLessThanOrEqual(46);
  }
  await page.getByRole("button", { name: "Change key" }).click();
  await expect(page.getByLabel("TMDB key", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Change name" }).click();
  await viewer.picture("settings-changing", true);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Keep the old key" }).click();
  await page.getByRole("button", { name: "Make new codes" }).click();
  const question = page.getByRole("dialog", { name: "Make new recovery codes?" });
  await question.getByLabel("Your password").fill(PASSWORD);
  await viewer.picture("new-codes-question");
  await question.getByRole("button", { name: "Make new codes" }).click();
  await expect(page.getByRole("dialog", { name: "Your recovery codes" }).getByRole("listitem")).toHaveCount(10);
});

test("pages and the light mark in the menu glide as in Forgaya", async ({ page, viewer }) => {
  await viewer.has("tv", 101, watching([1, 3]));
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Next to watch" })).toBeVisible();
  await watchMoves(page);
  const menu = page.locator('nav[aria-label="Main menu"]:visible');
  const side = page.viewportSize()!.width < 768 ? "x" : "y";

  // The page itself comes in, and not a sign that it is loading
  await menu.getByRole("link", { name: "My lists" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My lists");
  await expect.poll(() => movesOf(page)).toMatchObject({ pages: [{ from: "40px", ms: 240, title: "My lists" }] });
  // The browser tells of it with the next frame
  await expect.poll(async () => (await movesOf(page)).marks).toHaveLength(1);
  const [mark] = (await movesOf(page)).marks;
  expect(mark.ms).toBe(260);
  expect(Math.abs(mark[side]), "how far the mark glides").toBeGreaterThan(40);
  // Half way, to look at after the run
  await page.screenshot({ path: `pictures/${test.info().project.name}/half-way.png`, animations: "allow" });
  await letGo(page);

  await menu.getByRole("link", { name: "Coming soon" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Coming soon");
  await letGo(page);
  await menu.getByRole("link", { name: "Home" }).click();
  await expect(page.getByRole("region", { name: "Next to watch" })).toBeVisible();
  await letGo(page);
  await expect.poll(async () => (await movesOf(page)).pages.map(({ from }) => from)).toEqual(["40px", "40px", "-40px"]);
  await expect(page.locator("main")).toHaveCSS("opacity", "1");
});

test("nothing moves for somebody who asked for less motion", async ({ page, viewer }) => {
  await viewer.has("tv", 101, watching([1, 3]));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await watchMoves(page);
  await page.locator('nav[aria-label="Main menu"]:visible').getByRole("link", { name: "My lists" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My lists");
  const { pages, marks } = await movesOf(page);
  expect(pages).toEqual([]);
  expect(marks.every(({ ms }) => ms < 1)).toBe(true);
});
