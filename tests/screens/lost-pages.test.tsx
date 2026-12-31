import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SignInProblem from "@/app/(auth)/error";
import PageProblem from "@/app/(main)/error";
import NotFound from "@/app/not-found";

vi.mock("@/components/pwa/offline-context", () => ({ OfflineNotice: () => null }));

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("A page that can not be shown", () => {
  it("says that an address leads nowhere, and where to go on", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("There is no page at this address");
    expect(screen.getByRole("link", { name: "Open Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Find a title" })).toHaveAttribute("href", "/search");
  });

  it.each([
    ["the site", PageProblem],
    ["signing in", SignInProblem],
  ])("tries again after a page of %s broke", (_, Problem) => {
    const retry = vi.fn();
    render(<Problem error={new Error("secret words of a program")} retry={retry} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This page could not be shown");
    expect(screen.queryByText(/secret/)).toBeNull();
    expect(screen.getByRole("link", { name: "Open Home" })).toHaveAttribute("href", "/");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
