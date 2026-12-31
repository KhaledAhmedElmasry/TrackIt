import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BottomBar } from "@/components/layout/bottom-bar";
import { PhoneTop } from "@/components/layout/phone-top";
import { Sidebar } from "@/components/layout/sidebar";

const page = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => page.path, useRouter: () => ({ push: () => {}, back: () => {} }) }));

beforeEach(() => Object.assign(page, { path: "/" }));

const menu = () => within(screen.getByRole("navigation", { name: "Main menu" }));
const pagesOf = (links: HTMLElement[]) =>
  links.map((link) => [link.getAttribute("aria-label") ?? link.textContent, link.getAttribute("href")]);

describe("the menu at the side", () => {
  it("has the search, and opens the five pages", () => {
    render(<Sidebar unread={0} />);
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
    expect(pagesOf(menu().getAllByRole("link"))).toEqual([
      ["Home", "/"],
      ["My lists", "/lists"],
      ["Coming soon", "/coming-soon"],
      ["Notifications", "/notifications"],
      ["Settings", "/profile"],
    ]);
  });

  it("counts what is new", () => {
    const { rerender } = render(<Sidebar unread={3} />);
    expect(menu().getByRole("link", { name: "Notifications, 3 new" })).toHaveTextContent("3");
    rerender(<Sidebar unread={120} />);
    expect(menu().getByRole("link", { name: "Notifications, 120 new" })).toHaveTextContent("99+");
  });
});

describe("the menu of a phone", () => {
  it("opens the three pages, and the search beside them", () => {
    render(<BottomBar />);
    expect(pagesOf(menu().getAllByRole("link"))).toEqual([
      ["Home", "/"],
      ["My lists", "/lists"],
      ["Coming soon", "/coming-soon"],
      ["Search", "/search"],
    ]);
  });

  it.each(["/", "/lists", "/coming-soon"])("has the notifications and the settings at the top of %s", (path) => {
    page.path = path;
    render(<PhoneTop unread={2} />);
    expect(pagesOf(screen.getAllByRole("link").slice(-2))).toEqual([
      ["Notifications, 2 new", "/notifications"],
      ["Settings", "/profile"],
    ]);
  });

  it.each(["/notifications", "/profile"])("has a way back at the top of %s", (path) => {
    page.path = path;
    render(<PhoneTop unread={0} />);
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("types a search on the page of the search", () => {
    page.path = "/search";
    render(<PhoneTop unread={0} />);
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
  });
});

describe.each([
  ["the menu at the side", () => <Sidebar unread={0} />],
  ["the menu of a phone", () => <BottomBar />],
])("%s", (_name, Menu) => {
  const current = () => menu().getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");

  it.each([
    ["/", "Home"],
    ["/lists", "My lists"],
    ["/coming-soon", "Coming soon"],
  ])("marks where you are on %s", (path, name) => {
    page.path = path;
    render(<Menu />);
    expect(current().map((link) => link.textContent)).toEqual([name]);
  });

  it("marks nothing on the page of a title", () => {
    page.path = "/title/movie/101";
    render(<Menu />);
    expect(current()).toEqual([]);
  });
});
