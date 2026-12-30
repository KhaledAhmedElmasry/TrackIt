import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConnectPage from "@/app/(auth)/connect/page";
import ConnectedPage from "@/app/(auth)/connect/done/page";
import LoginPage from "@/app/(auth)/login/page";
import { fakeServer, refuse } from "./fake-server";

const account = vi.hoisted(() => ({
  user: null as { email: string } | null,
  isLoading: false,
  refreshUser: vi.fn(async () => {}),
  logout: vi.fn(async () => {}),
}));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));

const place = vi.hoisted(() => ({
  query: "",
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  leaveTo: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => place.router,
  useSearchParams: () => new URLSearchParams(place.query),
}));
vi.mock("@/lib/client/leave-to", () => ({ leaveTo: place.leaveTo }));

const REQUEST = {
  response_type: "code",
  client_id: "forgaya",
  redirect_uri: "http://127.0.0.1:50123/signed-in",
  state: "a-made-up-state-1234",
  code_challenge: "A".repeat(43),
  code_challenge_method: "S256",
};
const QUERY = new URLSearchParams(REQUEST).toString();
const BACK = `${REQUEST.redirect_uri}?code=abc&state=${REQUEST.state}`;
const ALLOW = "POST /api/auth/app/allow";
const VIEWER = { email: "viewer@example.com" };

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  account.user = null;
  account.isLoading = false;
  place.query = QUERY;
  sessionStorage.clear();
  for (const mock of [account.refreshUser, account.logout, place.leaveTo, ...Object.values(place.router)]) mock.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe("Signing in to Forgaya through the website", () => {
  it("shows the account to somebody who is signed in, and goes back with one press", async () => {
    account.user = VIEWER;
    const server = fakeServer({ [ALLOW]: { success: true, data: { redirectTo: BACK } } });
    render(<ConnectPage />);
    expect(screen.getByRole("heading", { name: "Sign in to Forgaya" })).toBeInTheDocument();
    expect(screen.getByText(VIEWER.email)).toBeInTheDocument();
    // Another program on the computer could have opened this page
    expect(server.sent(ALLOW)).toEqual([]);

    press("Continue");
    await waitFor(() => expect(place.leaveTo).toHaveBeenCalledWith(BACK));
    expect(server.sent(ALLOW)).toEqual([REQUEST]);
  });

  it("asks somebody who is not to sign in first, and then goes on by itself", async () => {
    const server = fakeServer({
      "POST /api/auth/login": { success: true, data: {} },
      [ALLOW]: { success: true, data: { redirectTo: BACK } },
    });
    const connect = render(<ConnectPage />);
    await waitFor(() => expect(place.router.replace).toHaveBeenCalledWith("/login"));
    connect.unmount();

    const login = render(<LoginPage />);
    expect(screen.getByText(/to go on to Forgaya/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: VIEWER.email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "made-up-1" } });
    press("Sign in");
    await waitFor(() => expect(place.router.replace).toHaveBeenLastCalledWith(`/connect?${QUERY}`));
    login.unmount();

    account.user = VIEWER;
    const again = render(<ConnectPage />);
    await waitFor(() => expect(place.leaveTo).toHaveBeenCalledWith(BACK));
    expect(server.sent(ALLOW)).toHaveLength(1);
    again.unmount();

    // Only once. The next time asks again
    render(<ConnectPage />);
    await act(async () => {});
    expect(server.sent(ALLOW)).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("tells Forgaya when the viewer does not want to", () => {
    account.user = VIEWER;
    render(<ConnectPage />);
    press("Not now");
    expect(place.leaveTo).toHaveBeenCalledWith(`${REQUEST.redirect_uri}?error=access_denied&state=${REQUEST.state}`);
  });

  it("can go on with another account", async () => {
    account.user = VIEWER;
    render(<ConnectPage />);
    press("Use another account");
    await waitFor(() => expect(account.logout).toHaveBeenCalledOnce());
    render(<LoginPage />);
    expect(screen.getByText(/to go on to Forgaya/)).toBeInTheDocument();
  });

  it("says what went wrong, and looks whether the sign-in ended", async () => {
    account.user = VIEWER;
    fakeServer({ [ALLOW]: refuse(401, "This sign-in has ended. Please sign in again.", "UNAUTHORIZED") });
    render(<ConnectPage />);
    press("Continue");
    expect(await screen.findByRole("alert")).toHaveTextContent("This sign-in has ended");
    expect(account.refreshUser).toHaveBeenCalledOnce();
    expect(place.leaveTo).not.toHaveBeenCalled();
  });

  it.each([
    ["nothing", ""],
    ["another website to go back to", new URLSearchParams({ ...REQUEST, redirect_uri: "https://somewhere.example/" }).toString()],
  ])("does nothing with %s in the address", (_, query) => {
    account.user = VIEWER;
    place.query = query;
    render(<ConnectPage />);
    expect(screen.getByText(/press the button there again/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(place.router.replace).not.toHaveBeenCalled();
  });

  it("sends the viewer back to Forgaya at the end", () => {
    place.query = "";
    const good = render(<ConnectedPage />);
    expect(screen.getByRole("heading", { name: "You are signed in to Forgaya" })).toBeInTheDocument();
    good.unmount();
    place.query = "problem=1";
    render(<ConnectedPage />);
    expect(screen.getByRole("heading", { name: "Forgaya is not signed in" })).toBeInTheDocument();
  });

  it("does not change signing in to the website itself", async () => {
    fakeServer({ "POST /api/auth/login": { success: true, data: {} } });
    render(<LoginPage />);
    expect(screen.queryByText(/Forgaya/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: VIEWER.email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "made-up-1" } });
    press("Sign in");
    await waitFor(() => expect(place.router.replace).toHaveBeenCalledWith("/"));
  });
});
