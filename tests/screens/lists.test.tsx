import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ListsPage from "@/app/(main)/lists/page";
import { clearCache } from "@/lib/client/cache";
import { press } from "@/lib/client/outbox";
import { type Call, pretendServer } from "./viewer";

const account = vi.hoisted(() => ({ user: null as object | null, isLoading: false }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));
// As in Next.js, where the address also follows history.replaceState
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const listeners = new Set<() => void>();
  const replace = window.history.replaceState.bind(window.history);
  window.history.replaceState = (...change) => {
    replace(...change);
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener));
  return {
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  };
});

const title = (tmdbId: number, name: string, status: string, more: object = {}) => ({
  tmdbId,
  mediaType: "tv",
  status,
  notify: false,
  rating: null,
  override: null,
  watchedEpisodes: [],
  minimalSnapshot: { title: name, posterPath: "/poster.jpg", yearRange: "2024 - " },
  ...more,
});
const LIGHTS = title(1, "Northern Lights", "currently_watching", { rating: 8.5 });
const TIDE = title(2, "Winter Tide", "currently_watching", { override: "on_hold" });
const TRAM = title(3, "Night Tram", "currently_watching", { override: "dropped" });
const KITES = title(4, "Harbor of Kites", "want_to_watch", {
  mediaType: "movie",
  minimalSnapshot: { title: "Harbor of Kites", posterPath: null, yearRange: "2014" },
});

let items: object[];
let saves: Call[];

beforeEach(() => {
  clearCache();
  window.history.replaceState(null, "", "/lists");
  account.user = { id: "viewer-1" };
  items = [LIGHTS, TIDE, TRAM, KITES];
  saves = pretendServer({
    "/api/tracking": () => ({
      items,
      counts: { currentlyWatching: 3, wantToWatch: 1, watched: 0, total: 4 },
    }),
  });
});
afterEach(async () => {
  cleanup();
  clearCache();
  await act(async () => saves.forEach(({ answer }) => answer(200)));
  vi.unstubAllGlobals();
});

const open = async (address = "/lists") => {
  window.history.replaceState(null, "", address);
  await act(async () => {
    render(<ListsPage />);
  });
};
const shown = () => screen.queryAllByRole("link").map((link) => link.getAttribute("href"));
const card = (name: string) => within(screen.getByText(name).closest("li")!);
/** A button of the choices, by its words and its number: "Watching 3". */
const choice = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name.replace(/ (?=\d)/, " ?")}$`) });
const choose = (name: string) => fireEvent.click(choice(name));
/** What to show of the list, from its drop-down. */
const pick = (name: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: "What to show" }));
  fireEvent.click(screen.getByRole("option", { name }));
};

describe("My lists", () => {
  it("opens with what is being watched, and counts every list", async () => {
    await open();
    expect(shown()).toEqual(["/title/tv/1", "/title/tv/2", "/title/tv/3"]);
    expect(choice("Watching 3")).toHaveAttribute("aria-pressed", "true");
    expect(choice("Want to watch 1")).toHaveAttribute("aria-pressed", "false");
    expect(choice("Watched 0")).toBeInTheDocument();
  });

  it("shows the years, the rating, and what was put away", async () => {
    await open();
    expect(card("Northern Lights").getByText("Since 2024")).toBeInTheDocument();
    expect(card("Northern Lights").getByText("8.5")).toBeInTheDocument();
    expect(card("Winter Tide").getByText("On hold")).toBeInTheDocument();
    expect(card("Night Tram").getByText("Dropped")).toBeInTheDocument();
  });

  it.each([
    ["/lists?tab=want_to_watch", "Want to watch 1"],
    ["/lists?tab=currently_watching", "Watching 3"],
    ["/lists?tab=watching", "Watching 3"],
    ["/lists?tab=watched", "Watched 0"],
    ["/lists?tab=something", "Watching 3"],
  ])("%s opens that list", async (address, name) => {
    await open(address);
    expect(choice(name)).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the chosen list in the address, so the way back leads to it", async () => {
    await open();
    choose("Want to watch 1");
    expect(shown()).toEqual(["/title/movie/4"]);
    expect(window.location.search).toBe("?tab=want_to_watch");
  });

  it("shows only movies or only series", async () => {
    items = [LIGHTS, title(5, "Low Tide", "currently_watching", { mediaType: "movie" })];
    await open();
    pick("Movies");
    expect(shown()).toEqual(["/title/movie/5"]);
    expect(screen.getByText("1 title")).toBeInTheDocument();
    pick("Series");
    expect(shown()).toEqual(["/title/tv/1"]);
    pick("Everything");
    expect(shown()).toHaveLength(2);
  });

  it("says what fills an empty list, and when it only has the other kind", async () => {
    await open("/lists?tab=watched");
    expect(screen.getByText("Nothing in Watched yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find a title" })).toHaveAttribute("href", "/search");

    choose("Want to watch 1");
    pick("Series");
    expect(screen.getByText("No series in Want to watch")).toBeInTheDocument();
  });

  it("shows a press from another page before it is saved", async () => {
    press("viewer-1", { tmdbId: 1, mediaType: "tv", name: "Northern Lights" }, { type: "override", override: "dropped" });
    await open();
    expect(card("Northern Lights").getByText("Dropped")).toBeInTheDocument();
  });

  it("asks to sign in first", async () => {
    account.user = null;
    await open();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("says when it can not be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no internet")));
    await open();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the server");
  });
});
