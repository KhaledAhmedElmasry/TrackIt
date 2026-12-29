import type { Page } from "@playwright/test";

/** Where things are on the pages. When the design changes, only this file has to follow. */
export function home(page: Page) {
  return {
    open: () => page.goto("/"),
    /** The box of a series with its next episode. */
    series: (name: string) => {
      const box = page.getByRole("article").filter({ has: page.getByRole("link", { name, exact: true }) });
      return {
        box,
        next: (code: string) => box.getByText(`NEXT · ${code}`),
        count: (watched: number, all: number) => box.getByText(`${watched} OF ${all} EPISODES`),
        markWatched: box.getByRole("button", { name: "Mark watched" }),
      };
    },
    nothingInProgress: page.getByText("Nothing in progress."),
  };
}

export function title(page: Page) {
  const tracking = page.getByRole("region", { name: "Your tracking" });
  return {
    open: (type: "tv" | "movie", id: number) => page.goto(`/title/${type}/${id}`),
    episode: (number: number) => page.getByRole("button", { name: new RegExp(`^Episode ${number},`) }),
    count: (watched: number, all: number) => page.getByText(`${watched} of ${all} episodes watched`),
    seasonCount: (watched: number, aired: number) => page.getByText(`${watched} OF ${aired} AIRED`),
    season: (number: number) => page.getByRole("tab", { name: new RegExp(`^Season ${number}`) }),
    markSeason: page.getByRole("button", { name: "Mark season watched" }),
    upToHere: page.getByRole("button", { name: "Watched up to here" }),
    nothingLeft: page.getByText("Nothing left to watch"),
    add: tracking.getByRole("button", { name: "Want to watch" }),
    status: (name: string) => tracking.getByRole("button", { name, exact: true }),
    rating: (value: string) => tracking.getByText(`${value} /10`),
    rate: async (value: string) => {
      await tracking.getByRole("button", { name: /^(Rate it|Change)$/ }).click();
      const box = page.getByRole("dialog");
      await box.getByRole("spinbutton").fill(value);
      await box.getByRole("button", { name: /save/i }).click();
    },
    notify: tracking.getByRole("switch"),
    markWatched: tracking.getByRole("button", { name: /seen it|Mark watched/ }),
    markUnwatched: tracking.getByRole("button", { name: "Mark unwatched" }),
    remove: page.getByRole("button", { name: "Remove from my lists" }),
    notOnLists: page.getByText("Not on your lists yet"),
  };
}

/** The message that says a press was not saved. */
export const notSaved = (page: Page) => page.getByRole("alert").filter({ hasText: "could not be saved" });

export const signOut = async (page: Page) => {
  await page.getByRole("button", { name: "Sign Out" }).click();
  await page.waitForURL("**/login");
};
