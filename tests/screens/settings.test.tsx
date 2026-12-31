import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "@/app/(main)/profile/page";
import { BRAND } from "@/lib/brand";
import { cacheKey, clearCache, getCached, setCached } from "@/lib/client/cache";
import { fakeServer, refuse } from "./fake-server";
import { addDialogsToJsdom } from "./jsdom-dialog";

const account = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  isLoading: false,
  refreshUser: vi.fn(async () => {}),
  logout: vi.fn(async () => {}),
}));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const CODES = Array.from({ length: 10 }, (_, at) => `AAAA-BBBB-CCC${at}`);
const KEYS = { success: true, data: { tmdb: { configured: true, lastFour: "wxyz" } } };

const part = (name: string) => within(screen.getByRole("region", { name }));
const inDialog = (name: string) => within(screen.getByRole("dialog", { name }));
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

let server: ReturnType<typeof fakeServer>;
let saved: Array<{ name: string; file: Blob }>;

beforeAll(addDialogsToJsdom);
beforeEach(() => {
  account.user = { id: "viewer", email: "viewer@example.com", username: "Kite", isVerified: true, hasTmdbKey: true };
  account.isLoading = false;
  for (const mock of [account.refreshUser, account.logout, ...Object.values(router)]) mock.mockClear();
  server = fakeServer({ "GET /api/keys": KEYS });

  saved = [];
  let last: Blob;
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: (blob: Blob) => ((last = blob), "blob:file"), revokeObjectURL: vi.fn() })
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    saved.push({ name: this.download, file: last });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearCache();
});

describe("Settings without an account", () => {
  it("offers both ways in", () => {
    account.user = null;
    render(<SettingsPage />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/signup");
    expect(screen.queryByRole("region", { name: "Your TMDB key" })).toBeNull();
  });
});

it("Settings is one block, with a part for each kind of thing", () => {
  render(<SettingsPage />);
  const names = screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent);
  expect(names).toEqual(["Your account", "Names and posters", "Your library", "About"]);
  const rows = (name: string) =>
    part(name)
      .getAllByRole("heading", { level: 3 })
      .map((title) => title.textContent);
  expect(rows("Your account")).toEqual(["viewer@example.com", "Name", "Recovery codes", "Delete account"]);
  expect(rows("Names and posters")).toEqual(["Your TMDB key"]);
  expect(rows("Your library")).toEqual(["Save a copy", "Bring a copy back"]);
});

describe("The account in Settings", () => {
  it("says who is signed in, and whether the email is confirmed", () => {
    const { rerender } = render(<SettingsPage />);
    expect(part("Your account").getByText("viewer@example.com")).toBeInTheDocument();
    expect(part("Your account").getByText("Confirmed")).toBeInTheDocument();

    account.user = { ...account.user, isVerified: false };
    rerender(<SettingsPage />);
    expect(part("Your account").getByText("Not confirmed yet")).toBeInTheDocument();
  });

  it("saves a new name", async () => {
    server.answers["POST /api/user/username"] = { success: true };
    account.refreshUser.mockImplementationOnce(async () => {
      account.user = { ...account.user, username: "Tide" };
    });
    const { rerender } = render(<SettingsPage />);
    expect(part("Name").getByText("Kite")).toBeInTheDocument();
    press("Change name");
    expect(screen.getByLabelText("Your name")).toHaveValue("Kite");
    expect(screen.getByLabelText("Your name")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Save name" })).toBeDisabled();
    type("Your name", " Tide ");
    press("Save name");
    expect(await screen.findByText("Your name is saved.")).toBeInTheDocument();
    expect(server.sent("POST /api/user/username")).toEqual([{ username: "Tide" }]);
    rerender(<SettingsPage />);
    expect(part("Name").getByText("Tide")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).toBeNull();
    // The box is gone, so the keyboard goes on from its row
    expect(screen.getByRole("region", { name: "Name" })).toHaveFocus();
  });

  it("leaves the name as it is when the viewer changes their mind", () => {
    render(<SettingsPage />);
    press("Change name");
    type("Your name", "Tide");
    press("Cancel");
    expect(part("Name").getByText("Kite")).toBeInTheDocument();
    press("Change name");
    expect(screen.getByLabelText("Your name")).toHaveValue("Kite");
    expect(server.sent("POST /api/user/username")).toEqual([]);
  });

  it("says so when there is no name yet", () => {
    account.user = { ...account.user, username: null };
    render(<SettingsPage />);
    expect(part("Name").getByText("You have not set one.")).toBeInTheDocument();
  });

  it("says why a name was not saved", async () => {
    server.answers["POST /api/user/username"] = refuse(400, "A name needs 2 characters or more.");
    render(<SettingsPage />);
    press("Change name");
    type("Your name", "K");
    press("Save name");
    expect(await screen.findByRole("alert")).toHaveTextContent("needs 2 characters");
    expect(screen.getByLabelText("Your name")).toHaveValue("K");
  });

  it("signs out", () => {
    render(<SettingsPage />);
    press("Sign out");
    expect(account.logout).toHaveBeenCalledOnce();
  });
});

describe("The TMDB key in Settings", () => {
  it("shows only its last four characters", async () => {
    render(<SettingsPage />);
    expect(await part("Your TMDB key").findByText(/ends with wxyz/)).toBeInTheDocument();
  });

  it("can be replaced", async () => {
    server.answers["POST /api/keys"] = { success: true, data: { lastFour: "2222" } };
    render(<SettingsPage />);
    await screen.findByText(/ends with wxyz/);
    press("Change key");
    server.answers["GET /api/keys"] = { success: true, data: { tmdb: { configured: true, lastFour: "2222" } } };
    fireEvent.change(part("Your TMDB key").getByLabelText("TMDB key", { selector: "input" }), {
      target: { value: "a-new-made-up-2222" },
    });
    press("Save key");
    expect(await screen.findByText(/ends with 2222/)).toBeInTheDocument();
    expect(server.sent("POST /api/keys")).toEqual([{ keyType: "tmdb", key: "a-new-made-up-2222" }]);
    expect(screen.queryByRole("button", { name: "Save key" })).toBeNull();
    expect(account.refreshUser).toHaveBeenCalled();
  });

  it("stays until its removal is confirmed", async () => {
    server.answers["DELETE /api/keys"] = { success: true };
    render(<SettingsPage />);
    press("Remove key");
    // The button that was pressed is gone, so the keyboard stays in the same part
    expect(screen.getByRole("region", { name: "Your TMDB key" })).toContainElement(document.activeElement as HTMLElement);
    press("Keep it");
    expect(server.sent("DELETE /api/keys")).toEqual([]);

    press("Remove key");
    press("Yes, remove it");
    await waitFor(() => expect(account.refreshUser).toHaveBeenCalled());
    expect(server.sent("DELETE /api/keys")).toEqual([{ keyType: "tmdb" }]);
  });

  it("says when it was not removed", async () => {
    render(<SettingsPage />);
    press("Remove key");
    press("Yes, remove it");
    expect(await screen.findByRole("alert")).toHaveTextContent("The key was not removed. Check your connection and try again.");
  });

  it("asks for one when there is none, and says where to get it", () => {
    account.user = { ...account.user, hasTmdbKey: false };
    render(<SettingsPage />);
    const key = part("Your TMDB key");
    expect(key.getByLabelText("TMDB key", { selector: "input" })).toBeInTheDocument();
    expect(key.getByRole("link", { name: "Get a key on TMDB" })).toHaveAttribute("href", "https://www.themoviedb.org/settings/api");
  });
});

describe("The library as a file", () => {
  const choose = (text: string) =>
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [Object.assign(new File([text], "library.json"), { text: async () => text })] },
    });

  it("is downloaded", async () => {
    vi.mocked(fetch).mockImplementation(async (url) =>
      String(url) === "/api/user/export"
        ? new Response('{"version":1,"library":[]}', {
            headers: { "Content-Disposition": 'attachment; filename="trackema-export-2026-01-02.json"' },
          })
        : new Response(JSON.stringify(KEYS))
    );
    render(<SettingsPage />);
    press("Export");
    expect(await screen.findByText("Your library is downloaded.")).toBeInTheDocument();
    expect(saved.map(({ name }) => name)).toEqual(["trackema-export-2026-01-02.json"]);
  });

  it("saves no file when there is only a problem in it", async () => {
    server.answers["GET /api/user/export"] = { status: 500, success: false, error: "Export failed" };
    render(<SettingsPage />);
    press("Export");
    expect(await screen.findByRole("alert")).toHaveTextContent("Export failed");
    expect(saved).toEqual([]);
  });

  it("is read from a file, and says what came in", async () => {
    server.answers["POST /api/user/import"] = {
      success: true,
      data: { createdCount: 1, mergedCount: 12, totalProcessed: 13 },
    };
    render(<SettingsPage />);
    choose('{"version":1,"library":[]}');
    expect(await screen.findByText("1 title is new. 12 titles were here already, and their marks are joined.")).toBeInTheDocument();
    expect(server.sent("POST /api/user/import")).toEqual([{ version: 1, library: [] }]);
  });

  it("says when the file is not one of ours", async () => {
    server.answers["POST /api/user/import"] = refuse(400, "This is not a file that was exported here: Required");
    render(<SettingsPage />);
    choose("not a library");
    expect(await screen.findByRole("alert")).toHaveTextContent("This file can't be read. Choose one that was exported here.");
    expect(server.sent("POST /api/user/import")).toEqual([]);

    choose("{}");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("This is not a file that was exported here"));
  });
});

describe("New recovery codes", () => {
  const open = () => {
    render(<SettingsPage />);
    press("Make new codes");
    return inDialog("Make new recovery codes?");
  };

  it("ask for the password, and are shown once", async () => {
    server.answers["POST /api/auth/recovery-codes"] = { success: true, data: { recoveryCodes: CODES } };
    const question = open();
    expect(question.getByText(/old codes stop working/)).toBeInTheDocument();
    expect(question.getByLabelText("Your password")).toHaveAttribute("autocomplete", "current-password");
    fireEvent.change(question.getByLabelText("Your password"), { target: { value: "made-up-1" } });
    fireEvent.submit(question.getByLabelText<HTMLInputElement>("Your password").form!);

    expect(await screen.findByRole("dialog", { name: "Your recovery codes" })).toBeInTheDocument();
    expect(screen.getByText(CODES[9])).toBeInTheDocument();
    expect(server.sent("POST /api/auth/recovery-codes")).toEqual([{ password: "made-up-1" }]);

    press("Done");
    press("I saved them");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText(CODES[9])).toBeNull();
  });

  it("are not made with a wrong password", async () => {
    server.answers["POST /api/auth/recovery-codes"] = refuse(403, "This password is not right.", "WRONG_PASSWORD");
    const question = open();
    fireEvent.click(question.getByRole("button", { name: "Make new codes" }));
    expect(question.getByRole("alert")).toHaveTextContent("Type your password.");
    fireEvent.change(question.getByLabelText("Your password"), { target: { value: "wrong-1" } });
    fireEvent.click(question.getByRole("button", { name: "Make new codes" }));
    expect(await question.findByText("This password is not right.")).toBeInTheDocument();
  });

  it("say so when it is not known whether the old ones still work", async () => {
    const question = open();
    fireEvent.change(question.getByLabelText("Your password"), { target: { value: "made-up-1" } });
    fireEvent.click(question.getByRole("button", { name: "Make new codes" }));
    expect(await question.findByRole("alert")).toHaveTextContent("Your old codes may not work anymore.");
  });

  it("are still shown when the question was closed while they were made", async () => {
    let answer = () => {};
    server.answers["POST /api/auth/recovery-codes"] = () =>
      new Promise((resolve) => {
        answer = () => resolve({ success: true, data: { recoveryCodes: CODES } });
      });
    const question = open();
    fireEvent.change(question.getByLabelText("Your password"), { target: { value: "made-up-1" } });
    fireEvent.click(question.getByRole("button", { name: "Make new codes" }));
    const dialog = screen.getByRole<HTMLDialogElement>("dialog");
    dialog.close();
    fireEvent(dialog, new Event("close"));
    expect(screen.queryByRole("dialog")).toBeNull();
    answer();
    expect(await screen.findByRole("dialog", { name: "Your recovery codes" })).toBeInTheDocument();
  });
});

describe("Deleting the account", () => {
  const open = () => {
    render(<SettingsPage />);
    press("Delete account");
    return inDialog("Delete your account?");
  };

  it("needs the password, and forgets everything on this device", async () => {
    server.answers["DELETE /api/auth/delete-account"] = { success: true };
    setCached(cacheKey("viewer", "/api/tracking"), { items: [] });
    const question = open();
    fireEvent.change(question.getByLabelText("Your password"), { target: { value: "made-up-1" } });
    fireEvent.click(question.getByRole("button", { name: "Delete for good" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/signup"));
    expect(server.sent("DELETE /api/auth/delete-account")).toEqual([{ password: "made-up-1" }]);
    expect(getCached(cacheKey("viewer", "/api/tracking"))).toBeNull();
  });

  it("does nothing with a wrong password, or when the viewer keeps it", async () => {
    server.answers["DELETE /api/auth/delete-account"] = refuse(401, "This password is not right, so nothing was deleted.");
    const question = open();
    fireEvent.change(question.getByLabelText("Your password"), { target: { value: "wrong-1" } });
    fireEvent.click(question.getByRole("button", { name: "Delete for good" }));
    expect(await question.findByText(/nothing was deleted/)).toBeInTheDocument();
    fireEvent.click(question.getByRole("button", { name: "Keep my account" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

it("Settings gives TMDB its credit, and says nothing of what is gone", async () => {
  const { container } = render(<SettingsPage />);
  await screen.findByText(/ends with wxyz/);
  expect(screen.getByRole("img", { name: "TMDB" })).toBeInTheDocument();
  expect(part("About").getByText(/not endorsed or certified by TMDB/)).toBeInTheDocument();
  expect(part("About").getByRole("link", { name: "Source code" })).toHaveAttribute("href", BRAND.source);
  expect(part("About").getByText(/AGPL-3.0/)).toBeInTheDocument();
  expect(container).not.toHaveTextContent(/gemini|ntfy|bark|push|encrypt/i);
});
