import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FirstRunDialog } from "@/components/auth/first-run-dialog";
import { UnverifiedNotice } from "@/components/auth/unverified-notice";
import { OfflineNotice, OfflineProvider } from "@/components/pwa/offline-context";
import { addDialogsToJsdom } from "./jsdom-dialog";

const account = vi.hoisted(() => ({ user: null as object | null, refreshUser: vi.fn(async () => {}) }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));

const place = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => place.path }));

const answer = (status: number, body: object) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

beforeAll(addDialogsToJsdom);
beforeEach(() => {
  account.user = { id: "viewer", isVerified: false, hasTmdbKey: false };
  account.refreshUser.mockClear();
  place.path = "/";
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("The note about an email that is not confirmed", () => {
  it.each([null, { id: "viewer", isVerified: true }])("is not there for %j", (user) => {
    account.user = user;
    const { container } = render(<UnverifiedNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sends the email again, and says so", async () => {
    const send = answer(200, { success: true });
    render(<UnverifiedNotice />);
    fireEvent.click(screen.getByRole("button", { name: "Send the email again" }));

    expect(await screen.findByText(/A new email is on its way/)).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith("/api/auth/resend-verification", { method: "POST" });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says why it was not sent", async () => {
    answer(429, { success: false, error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many attempts." } });
    render(<UnverifiedNotice />);
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByText("Too many attempts.")).toBeInTheDocument();
    expect(screen.getByRole("button")).toBeEnabled();
  });
});

describe("The question for a TMDB key", () => {
  it.each([null, { id: "viewer", hasTmdbKey: true }])("does not come for %j", (user) => {
    account.user = user;
    render(<FirstRunDialog />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not come over Settings, where the key is asked for already", () => {
    place.path = "/profile";
    render(<FirstRunDialog />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("saves the key", async () => {
    const send = answer(200, { success: true });
    render(<FirstRunDialog />);
    fireEvent.change(screen.getByLabelText("TMDB key"), { target: { value: " a-made-up-key " } });
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));

    await waitFor(() => expect(account.refreshUser).toHaveBeenCalledOnce());
    expect(JSON.parse(String(send.mock.calls[0][1]!.body))).toEqual({ keyType: "tmdb", key: "a-made-up-key" });
  });

  it("says what is wrong with it, and keeps what was typed", async () => {
    answer(400, { success: false, error: { message: "TMDB does not know this key" } });
    render(<FirstRunDialog />);
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Paste your key first.");

    fireEvent.change(screen.getByLabelText("TMDB key"), { target: { value: "not-a-key" } });
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));
    expect(await screen.findByText("TMDB does not know this key")).toBeInTheDocument();
    expect(screen.getByLabelText("TMDB key")).toHaveValue("not-a-key");
    expect(account.refreshUser).not.toHaveBeenCalled();
  });

  it("can wait", () => {
    render(<FirstRunDialog />);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("The note about no connection", () => {
  it("comes and goes with the connection", () => {
    let isOnline = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => isOnline);
    render(
      <OfflineProvider>
        <OfflineNotice />
      </OfflineProvider>
    );
    expect(screen.queryByText("You are offline")).toBeNull();

    isOnline = false;
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(screen.getByText("You are offline")).toBeInTheDocument();

    isOnline = true;
    act(() => void window.dispatchEvent(new Event("online")));
    expect(screen.queryByText("You are offline")).toBeNull();
  });
});

it("the pages that are kept for no connection exist", () => {
  const list = /APP_SHELL_ASSETS = (\[[\s\S]*?\]);/.exec(readFileSync("public/sw.js", "utf8"))![1];
  const pages = [...list.matchAll(/"(\/[a-z]*)"/g)].map(([, path]) => path);
  expect(pages).toEqual(["/", "/search", "/lists", "/notifications", "/profile"]);
  for (const path of pages) expect(readFileSync(`app/(main)${path === "/" ? "" : path}/page.tsx`, "utf8")).toBeTruthy();
});
