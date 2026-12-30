import type { Page } from "@playwright/test";

/** Where things are on the pages. When the design changes, only this file has to follow. */
export function home(page: Page) {
  return {
    open: () => page.goto("/"),
    /** A series on Home: the large card, or the one in the list. */
    series: (name: string) => {
      const large = page
        .getByRole("region", { name: "Next to watch" })
        .filter({ has: page.getByRole("heading", { name, exact: true }) });
      const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) });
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
    // The series comes first, then the season
    count: (watched: number, all: number) => page.getByText(`${watched} of ${all} watched`, { exact: true }).first(),
    seasonCount: (watched: number, aired: number) => episodes.getByText(`${watched} of ${aired} watched`, { exact: true }),
    seasons,
    season: (name: string) => page.getByRole("option", { name, exact: true }),
    openSeason: async (number: number) => {
      await seasons.click();
      await page.getByRole("option", { name: `Season ${number}`, exact: true }).click();
    },
    markSeason: page.getByRole("button", { name: "Mark season as watched" }),
    upToHere: page.getByRole("button", { name: "Watched up to here" }),
    nothingLeft: page.getByText("You have watched every episode."),
    add,
    notOnLists: add,
    status: (name: string) => page.getByRole("group", { name: "Status" }).getByRole("button", { name, exact: true }),
    rating: (value: string) => page.getByText(value, { exact: true }),
    rate: async (value: string) => {
      await page.getByRole("button", { name: /^(Rate it|Change)$/ }).click();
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

/** The message that says a press was not saved. */
export const notSaved = (page: Page) => page.getByRole("alert").filter({ hasText: "could not be saved" });

export const signOut = async (page: Page) => {
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
};
