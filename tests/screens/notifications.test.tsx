import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NotificationsPage from "@/app/(main)/notifications/page";
import { useUnreadCount } from "@/components/layout/use-unread-count";
import { clearCache } from "@/lib/client/cache";
import { addDialogsToJsdom } from "./jsdom-dialog";
import { type Call, pretendServer } from "./viewer";

const account = vi.hoisted(() => ({ user: null as object | null, isLoading: false }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));
vi.mock("next/navigation", () => ({ usePathname: () => "/notifications" }));

const notification = (_id: string, title: string, more: object = {}) => ({
  _id,
  title,
  message: "Season 2, Episode 4 is now available.",
  link: "/title/tv/202",
  type: "new_episode",
  read: false,
  createdAt: "2026-12-29T09:00:00.000Z",
  ...more,
});

let kept: Array<ReturnType<typeof notification>>;
let saves: Call[];

/** The number in the menu, which has to follow the page. */
const Badge = () => <output>{useUnreadCount()}</output>;
const badge = () => screen.getByRole("status", { name: "" }).textContent;

addDialogsToJsdom();
beforeEach(() => {
  clearCache();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-29T12:00:00.000Z") });
  account.user = { id: "viewer-1" };
  kept = [
    notification("a", "New Episode: Northern Lights"),
    notification("b", "New Episode: Harbor Street"),
    notification("c", "Welcome", { read: true, link: null, type: "system", createdAt: "2026-12-27T09:00:00.000Z" }),
  ];
  const unreadCount = () => kept.filter(({ read }) => !read).length;
  saves = pretendServer({
    "/api/notifications": () => ({ notifications: kept, unreadCount: unreadCount() }),
    "/api/notifications?countOnly=1": () => ({ unreadCount: unreadCount() }),
  });
});
afterEach(() => {
  cleanup();
  clearCache();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const open = async () => {
  await act(async () => {
    render(
      <>
        <Badge />
        <NotificationsPage />
      </>
    );
  });
};
const row = (title: string) => within(screen.getByText(title).closest("li")!);
const titles = () => screen.queryAllByRole("listitem").map((item) => within(item).getByText(/Episode:|Welcome/).textContent);
const pressButton = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const answer = async (status: number) => act(async () => saves.at(-1)!.answer(status));

describe("Notifications", () => {
  it("shows what is new, since when, and where it leads", async () => {
    await open();
    expect(row("New Episode: Northern Lights").getByText("New")).toBeInTheDocument();
    expect(row("New Episode: Northern Lights").getByText("3 hours ago")).toBeInTheDocument();
    expect(row("New Episode: Northern Lights").getByRole("link")).toHaveAttribute("href", "/title/tv/202");
    expect(row("Welcome").queryByText("New")).toBeNull();
    expect(row("Welcome").queryByRole("link")).toBeNull();
    expect(badge()).toBe("2");
  });

  it("opening one marks it as read, and the menu knows at once", async () => {
    await open();
    fireEvent.click(row("New Episode: Northern Lights").getByRole("link"));
    expect(row("New Episode: Northern Lights").queryByText("New")).toBeNull();
    expect(badge()).toBe("1");
    expect(saves[0]).toMatchObject({ method: "POST", url: "/api/notifications", body: { id: "a" } });

    fireEvent.click(row("New Episode: Northern Lights").getByRole("link"));
    expect(saves).toHaveLength(1);
  });

  it("marks all as read", async () => {
    await open();
    pressButton("Mark all as read");
    expect(screen.queryByText("New")).toBeNull();
    expect(badge()).toBe("0");
    expect(saves[0]).toMatchObject({ method: "POST", body: {} });
    expect(screen.queryByRole("button", { name: "Mark all as read" })).toBeNull();
  });

  it("deletes one", async () => {
    await open();
    pressButton("Delete New Episode: Northern Lights");
    expect(titles()).toEqual(["New Episode: Harbor Street", "Welcome"]);
    expect(badge()).toBe("1");
    expect(saves[0]).toMatchObject({ method: "DELETE", body: { ids: ["a"] } });
  });

  it("brings it back with a message when it could not be deleted", async () => {
    await open();
    pressButton("Delete New Episode: Northern Lights");
    await answer(500);
    expect(titles()).toHaveLength(3);
    expect(badge()).toBe("2");
    expect(screen.getByRole("alert")).toHaveTextContent("could not be saved");
  });

  it("deletes several", async () => {
    await open();
    pressButton("Select");
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "New Episode: Harbor Street" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Welcome" }));
    pressButton("Delete 2");
    expect(titles()).toEqual(["New Episode: Northern Lights"]);
    expect(saves[0].body).toEqual({ ids: ["b", "c"] });
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("asks before it deletes all of them", async () => {
    await open();
    pressButton("Select");
    pressButton("Select all");
    pressButton("Delete all");
    const question = within(screen.getByRole("dialog", { name: "Delete all notifications?" }));
    expect(saves).toHaveLength(0);

    fireEvent.click(question.getByRole("button", { name: "Keep them" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(titles()).toHaveLength(3);

    pressButton("Delete all");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete all" }));
    expect(saves[0]).toMatchObject({ method: "DELETE", body: { all: true } });
    expect(screen.getByText("Nothing new")).toBeInTheDocument();
    expect(badge()).toBe("0");
  });

  it("asks to sign in first", async () => {
    account.user = null;
    await open();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });
});
