import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BottomBar } from "@/components/layout/bottom-bar";
import { Sidebar } from "@/components/layout/sidebar";

const page = vi.hoisted(() => ({ path: "/", unread: 0 }));
vi.mock("next/navigation", () => ({ usePathname: () => page.path }));

beforeEach(() => Object.assign(page, { path: "/", unread: 0 }));

describe.each([
  ["the sidebar", Sidebar],
  ["the bar of a phone", BottomBar],
])("%s", (_name, Menu) => {
  const menu = () => within(screen.getByRole("navigation", { name: "Main menu" }));
  const current = () => menu().getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");

  it("opens the four pages", () => {
    render(<Menu unread={page.unread} />);
    const links = menu().getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Home", "/"],
      ["My lists", "/lists"],
      ["Notifications", "/notifications"],
      ["Settings", "/profile"],
    ]);
  });

  it.each([
    ["/", "Home"],
    ["/lists", "My lists"],
    ["/profile", "Settings"],
  ])("marks where you are on %s", (path, name) => {
    page.path = path;
    render(<Menu unread={page.unread} />);
    expect(current().map((link) => link.textContent)).toEqual([name]);
  });

  it.each(["/search", "/title/movie/101"])("marks nothing on %s", (path) => {
    page.path = path;
    render(<Menu unread={page.unread} />);
    expect(current()).toEqual([]);
  });

  it("counts what is new", () => {
    page.unread = 3;
    const { rerender } = render(<Menu unread={page.unread} />);
    expect(menu().getByRole("link", { name: "Notifications, 3 new" })).toHaveTextContent("3");

    page.unread = 120;
    rerender(<Menu unread={page.unread} />);
    expect(menu().getByRole("link", { name: "Notifications, 120 new" })).toHaveTextContent("99+");
  });
});
