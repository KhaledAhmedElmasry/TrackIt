import { expect, type Page } from "@playwright/test";

/** Where things are on the pages. When the design changes, only this file has to follow. */
export function home(page: Page) {
  return {
    open: () => page.goto("/"),
    /** A series on Home: the large card, or the one in the list. */
    series: (name: string) => {
      const large = page
        .getByRole("region", { name: "Next to watch" })
        .getByRole("listitem")
        .filter({ has: page.getByRole("heading", { name, exact: true }) });
      const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: new RegExp(`^${name}`) }) });
      const box = large.or(row).first();
      return {
        box,
        next: (code: string) => {
          const [, season, episode] = /^S0*(\d+) E0*(\d+)$/.exec(code)!;
          return box.getByText(new RegExp(`S${season} E${episode}\\b|season ${season}, episode ${episode}\\b`));
        },
        markWatched: box.getByRole("button", { name: /^Mark (.+ )?as watched$/ }),
      };
    },
    /** Slides the large card of a series into the middle, where it can be pressed. */
    show: async (name: string) => {
      const row = page.getByRole("region", { name: "Next to watch" }).getByRole("list");
      const card = row.locator("li").filter({ hasText: name });
      await card.waitFor();
      // As a finger does it. The button of the card beside it has a test of its own
      await row.evaluate((list, title) => {
        const card = [...list.children].find((one) => one.textContent?.includes(title)) as HTMLElement;
        list.scrollTo({ left: card.offsetLeft - (list.firstElementChild as HTMLElement).offsetLeft, behavior: "instant" });
      }, name);
      await expect(page.getByRole("button", { name: `Show ${name}` })).toHaveCount(0);
    },
    nothingInProgress: page.getByText("No series is in progress"),
  };
}

export function title(page: Page) {
  const episodes = page.getByRole("region", { name: "Episodes" });
  const add = page.getByRole("button", { name: "Add to Want to watch" });
  const seasons = page.getByRole("combobox", { name: "Season", exact: true });
  return {
    open: (type: "tv" | "movie", id: number) => page.goto(`/title/${type}/${id}`),
    episode: (number: number) => page.getByRole("button", { name: new RegExp(`^Episode ${number},`) }),
    // The series comes first, then the season. A computer and a phone say it in different places
    count: (watched: number, all: number) =>
      page.getByText(new RegExp(`(^|\\D)${watched} of ${all} watched$`)).filter({ visible: true }).first(),
    seasonCount: (watched: number, aired: number) => episodes.getByText(`${watched} of ${aired} watched`, { exact: true }),
    seasons,
    season: (name: string) => page.getByRole("option", { name, exact: true }),
    openSeason: async (number: number) => {
      await seasons.click();
      await page.getByRole("option", { name: `Season ${number}`, exact: true }).click();
    },
    markSeason: page.getByRole("button", { name: "Mark season as watched" }),
    watchedUpTo: async (number: number) => {
      const mark = page.getByRole("button", { name: new RegExp(`^Episode ${number},`) });
      const upToHere = page.getByRole("listitem").filter({ has: mark }).getByRole("button", { name: "Watched up to here" });
      // A finger gets it after the mark, and a mouse brings it by itself
      if (!(await upToHere.isVisible())) await mark.click();
      await upToHere.click();
    },
    nothingLeft: page.getByText("You have watched every episode."),
    add,
    notOnLists: add,
    status: (name: string) => page.getByRole("group", { name: "Status" }).getByRole("button", { name, exact: true }),
    rating: (value: string) => page.getByRole("button", { name: `My rating ${value} of 10` }),
    rate: async (value: string) => {
      await page.getByRole("button", { name: /^My rating/ }).click();
      await page.getByLabel("From 0 to 10").fill(value);
      await page.getByRole("button", { name: "Save", exact: true }).click();
    },
    notify: page.getByRole("switch"),
    markWatched: page.getByRole("button", { name: "Mark as watched", exact: true }),
    markUnwatched: page.getByRole("button", { name: "Mark as not watched", exact: true }),
    remove: async () => {
      await page.getByRole("button", { name: "Remove from my lists" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
    },
  };
}

/** The box to type a search in. A phone has it on a page of its own. */
export async function searchBox(page: Page) {
  const box = page.getByRole("searchbox");
  if (!(await box.isVisible())) await page.getByRole("link", { name: "Search" }).click();
  return box;
}

/** The message that says a press was not saved. */
export const notSaved = (page: Page) => page.getByRole("alert").filter({ hasText: "could not be saved" });

/** Without loading the site anew. The page of a title has no button for it on a phone, and Home has. */
export async function openSettings(page: Page) {
  const link = page.locator('a[href="/profile"]:visible').first();
  if (!(await link.isVisible())) await page.locator('nav a[href="/"]:visible').click();
  await link.click();
}

export const signOut = async (page: Page) => {
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
};
