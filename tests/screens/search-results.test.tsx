import { SaveProblem } from "@/components/tracking/save-problem";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchContext } from "@/components/search/search-context";
import { SearchResults } from "@/components/search/search-results";
import { clearCache } from "@/lib/client/cache";

const account = vi.hoisted(() => ({ user: { id: "viewer", hasTmdbKey: true } as object | null }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));

const found = (id: number, title: string, more: object = {}) => ({
  id,
  title,
  mediaType: "movie",
  posterPath: "/poster.jpg",
  releaseYear: 2008,
  endYear: 2008,
  yearRange: "2008",
  ...more,
});
const HARBOR = [
  found(1, "Foggy Harbor"),
  found(2, "Harbor Street", { mediaType: "tv", releaseYear: 2022, endYear: null, yearRange: "2022" }),
  found(3, "Harbor of Kites", { releaseYear: null, endYear: null, yearRange: "TBA", posterPath: null }),
];

let answers: Record<string, () => object | Promise<object>>;
const calls: Array<{ url: string; body?: { items?: Array<{ tmdbId: number }> } }> = [];
const asked = (start: string) => calls.filter(({ url }) => url.startsWith(start));
const problem = (message: string) => ({ status: 400, success: false, error: { code: "VALIDATION_ERROR", message } });

const show = (query: string) => (
  <SearchContext value={{ query, setQuery: () => {}, startOpening: () => true, endOpening: () => false }}>
    <SearchResults />
  </SearchContext>
);
const card = async (title: string) => within((await screen.findByText(title)).closest("li")!);

beforeEach(() => {
  account.user = { id: "viewer", hasTmdbKey: true };
  calls.length = 0;
  answers = {
    "/api/tmdb/search": () => ({ success: true, data: { results: HARBOR } }),
    "GET /api/tracking": () => ({
      success: true,
      data: { items: [{ tmdbId: 2, mediaType: "tv", status: "currently_watching" }] },
    }),
    "POST /api/tracking": () => ({ success: true, data: {} }),
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = String(input);
    const method = options?.method ?? "GET";
    calls.push({ url: `${method} ${url}`, body: options?.body ? JSON.parse(String(options.body)) : undefined });
    if (options?.signal?.aborted) throw new DOMException("stopped", "AbortError");
    const answer = Object.entries(answers).find(([start]) => `${method} ${url}`.startsWith(start) || url.startsWith(start));
    const { status = 200, ...body } = (await answer![1]()) as { status?: number };
    return new Response(JSON.stringify(body), { status });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  clearCache();
});

describe("The search results", () => {
  it("show what each title is, and the list it is on", async () => {
    render(show("harbor one"));

    expect((await card("Foggy Harbor")).getByText("Movie, 2008")).toBeInTheDocument();
    const street = await card("Harbor Street");
    expect(street.getByText("Series, 2022")).toBeInTheDocument();
    expect(await street.findByText("Watching")).toBeInTheDocument();
    expect(street.getByRole("link")).toHaveAttribute("href", "/title/tv/2");
    expect(street.queryByRole("button")).toBeNull();
    expect((await card("Harbor of Kites")).getByText("Movie")).toBeInTheDocument();
    expect(screen.getByText("3 results")).toBeInTheDocument();
  });

  it("the plus puts a title on the list at once", async () => {
    let save: (answer: object) => void = () => {};
    answers["POST /api/tracking"] = () => new Promise((resolve) => (save = resolve));
    render(show("harbor two"));
    fireEvent.click((await card("Foggy Harbor")).getByRole("button", { name: "Add Foggy Harbor to Want to watch" }));

    expect((await card("Foggy Harbor")).getByText("Want to watch")).toBeInTheDocument();
    await act(async () => save({ success: true, data: {} }));
    expect(asked("POST /api/tracking")).toMatchObject([
      { body: { tmdbId: 1, mediaType: "movie", title: "Foggy Harbor", posterPath: "/poster.jpg", yearRange: "2008" } },
    ]);
    expect((await card("Foggy Harbor")).getByText("Want to watch")).toBeInTheDocument();
  });

  it("the plus comes back with a message when it was not saved", async () => {
    answers["POST /api/tracking"] = () => problem("Something was wrong");
    render(
      <>
        <SaveProblem />
        {show("harbor three")}
      </>
    );
    fireEvent.click((await card("Foggy Harbor")).getByRole("button"));

    expect(await screen.findByText(/“Foggy Harbor” could not be saved.*Something was wrong/)).toBeInTheDocument();
    expect((await card("Foggy Harbor")).getByRole("button")).toBeInTheDocument();
  });

  it("asks again for only movies or only series", async () => {
    render(show("harbor four"));
    await card("Foggy Harbor");
    fireEvent.click(screen.getByRole("button", { name: "Series" }));
    await waitFor(() => expect(asked("GET /api/tmdb/search").at(-1)!.url).toContain("type=tv"));
    expect(screen.getByRole("button", { name: "Series" })).toHaveAttribute("aria-pressed", "true");
  });

  it("adds several at once, without the ones that are on a list", async () => {
    render(show("harbor five"));
    await (await card("Harbor Street")).findByText("Watching");
    fireEvent.click(screen.getByRole("button", { name: "Select several" }));
    expect((await card("Harbor Street")).queryByRole("checkbox")).toBeNull();

    fireEvent.click(screen.getByRole("checkbox", { name: "Foggy Harbor" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Harbor of Kites" }));
    fireEvent.click(screen.getByRole("button", { name: "Add 2 to Want to watch" }));

    await waitFor(() => expect(asked("POST /api/tracking/bulk")).toHaveLength(1));
    expect(asked("POST /api/tracking/bulk")[0].body!.items!.map(({ tmdbId }) => tmdbId)).toEqual([1, 3]);
    expect(await (await card("Harbor of Kites")).findByText("Want to watch")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("keeps the last results while the next ones are on the way, and forgets late answers", async () => {
    const waiting: Array<(answer: object) => void> = [];
    const { rerender } = render(show("harbor six"));
    await card("Foggy Harbor");

    answers["/api/tmdb/search"] = () => new Promise((resolve) => waiting.push(resolve));
    rerender(show("harbor six a"));
    await waitFor(() => expect(waiting).toHaveLength(1));
    rerender(show("harbor six ab"));
    await waitFor(() => expect(waiting).toHaveLength(2));
    expect(screen.getByText("Foggy Harbor")).toBeInTheDocument();

    await act(async () => waiting[1]({ success: true, data: { results: [found(9, "The Last One")] } }));
    await act(async () => waiting[0]({ success: true, data: { results: [found(8, "Too Late")] } }));
    expect(await screen.findByText("The Last One")).toBeInTheDocument();
    expect(screen.queryByText("Too Late")).toBeNull();
  });

  it("shows results that it had already without asking again", async () => {
    const { rerender } = render(show("harbor seven"));
    await card("Foggy Harbor");
    rerender(show(""));
    expect(screen.queryByText("Foggy Harbor")).toBeNull();
    rerender(show("harbor seven"));
    expect(screen.getByText("Foggy Harbor")).toBeInTheDocument();
    expect(asked("GET /api/tmdb/search")).toHaveLength(1);
  });

  it("says when there is nothing, and what went wrong", async () => {
    answers["/api/tmdb/search"] = () => ({ success: true, data: { results: [] } });
    const { rerender } = render(show("nowhere"));
    expect(await screen.findByText("Nothing found for “nowhere”")).toBeInTheDocument();

    answers["/api/tmdb/search"] = () => problem("TMDB is busy");
    rerender(show("somewhere"));
    expect(await screen.findByRole("alert")).toHaveTextContent("TMDB is busy");
    expect(screen.queryByText(/Nothing found/)).toBeNull();

    answers["/api/tmdb/search"] = () => ({ success: true, data: { results: HARBOR } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Foggy Harbor")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks for what is missing before searching", () => {
    account.user = { id: "viewer", hasTmdbKey: false };
    const { rerender } = render(show("harbor"));
    expect(screen.getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/profile");

    account.user = null;
    rerender(show("harbors"));
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(asked("GET /api/tmdb/search")).toHaveLength(0);
  });
});
