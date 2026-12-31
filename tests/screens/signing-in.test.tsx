import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import LoginPage from "@/app/(auth)/login/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import SignupPage from "@/app/(auth)/signup/page";
import VerifyEmailPage from "@/app/(auth)/verify-email/page";
import { cacheKey, clearCache, getCached, setCached } from "@/lib/client/cache";
import { fakeServer, refuse } from "./fake-server";
import { addDialogsToJsdom } from "./jsdom-dialog";

const account = vi.hoisted(() => ({ user: null as object | null, refreshUser: vi.fn(async () => {}) }));
vi.mock("@/components/auth/auth-context", () => ({ useAuth: () => account }));

const place = vi.hoisted(() => ({
  query: "",
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => place.router,
  useSearchParams: () => new URLSearchParams(place.query),
}));

const EMAIL = "viewer@example.com";
const PASSWORD = "made-up-1";
const TOKEN = "0123456789abcdef0123456789abcdef";
const CODES = Array.from({ length: 10 }, (_, at) => `AAAA-BBBB-CCC${at}`);

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
/** What Enter in a box does. */
const enter = (label: string) => fireEvent.submit(screen.getByLabelText<HTMLInputElement>(label).form!);

beforeAll(addDialogsToJsdom);
beforeEach(() => {
  account.user = null;
  place.query = "";
  for (const mock of [account.refreshUser, ...Object.values(place.router)]) mock.mockClear();
  window.history.replaceState(null, "", "/signup");
});
afterEach(() => {
  vi.restoreAllMocks();
  clearCache();
});

describe("Signing in", () => {
  it("opens Home, and leaves nothing typed behind", async () => {
    const server = fakeServer({ "POST /api/auth/login": { success: true, data: {} } });
    render(<LoginPage />);
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
    type("Email", EMAIL);
    type("Password", PASSWORD);
    enter("Password");

    await waitFor(() => expect(place.router.replace).toHaveBeenCalledWith("/"));
    expect(account.refreshUser).toHaveBeenCalledOnce();
    expect(server.sent("POST /api/auth/login")).toEqual([{ email: EMAIL, password: PASSWORD }]);
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("says what is missing without asking the server", () => {
    const server = fakeServer({});
    render(<LoginPage />);
    press("Sign in");
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Type your email address.");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Type your password.");
    expect(server.sent("POST /api/auth/login")).toEqual([]);
  });

  it("says why it did not work, and can not be pressed twice", async () => {
    let answer = () => {};
    fakeServer({
      "POST /api/auth/login": () =>
        new Promise((resolve) => {
          answer = () => resolve(refuse(401, "The email or the password is not right."));
        }),
    });
    render(<LoginPage />);
    type("Email", EMAIL);
    type("Password", "wrong-1");
    press("Sign in");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();

    answer();
    expect(await screen.findByRole("alert")).toHaveTextContent("The email or the password is not right.");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(screen.getByLabelText("Email")).toHaveValue(EMAIL);
    expect(place.router.replace).not.toHaveBeenCalled();
  });

  it("says that there is no connection", async () => {
    fakeServer({});
    render(<LoginPage />);
    type("Email", EMAIL);
    type("Password", PASSWORD);
    press("Sign in");
    expect(await screen.findByRole("alert")).toHaveTextContent("You are not signed in. Check your connection and try again.");
  });

  it("knows the other ways in", () => {
    render(<LoginPage />);
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining(["/forgot-password", "/signup", "/reset-password?mode=recovery"]));
  });
});

describe("Creating an account", () => {
  const fill = (name = "") => {
    type("Name (optional)", name);
    type("Email", EMAIL);
    type("Password", PASSWORD);
  };

  it("shows the recovery codes before anything else can happen", async () => {
    const server = fakeServer({
      "POST /api/auth/signup": { status: 201, success: true, data: { recoveryCodes: CODES } },
    });
    render(<SignupPage />);
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    fill("Kite");
    press("Create account");

    expect(await screen.findByRole("dialog", { name: "Your recovery codes" })).toBeInTheDocument();
    expect(server.sent("POST /api/auth/signup")).toEqual([{ email: EMAIL, password: PASSWORD, username: "Kite" }]);
    // Knowing the account could bring other questions over the codes
    expect(account.refreshUser).not.toHaveBeenCalled();
    expect(place.router.replace).not.toHaveBeenCalled();

    press("Done");
    press("I saved them");
    await waitFor(() => expect(place.router.replace).toHaveBeenCalledWith("/"));
    expect(account.refreshUser).toHaveBeenCalledOnce();
    expect(screen.queryByText(CODES[0])).toBeNull();
  });

  it("leaves an empty name out", async () => {
    const server = fakeServer({ "POST /api/auth/signup": refuse(409, "An account with this email address already exists.") });
    render(<SignupPage />);
    fill("  ");
    press("Create account");
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
    expect(server.sent("POST /api/auth/signup")).toEqual([{ email: EMAIL, password: PASSWORD }]);
  });

  it.each([
    ["short-1", "Your password needs 8 characters or more, a letter and a number."],
    ["only-letters", "Your password needs 8 characters or more, a letter and a number."],
    ["", "Type a password."],
  ])("does not send the password %j", (password, words) => {
    const server = fakeServer({});
    render(<SignupPage />);
    fill();
    type("Password", password);
    enter("Password");
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(server.sent("POST /api/auth/signup")).toEqual([]);
  });

  it("shows which rules of a password are kept", () => {
    render(<SignupPage />);
    type("Password", "kites");
    const rules = () => screen.getByLabelText("Password").getAttribute("aria-describedby");
    expect(rules()).toBeTruthy();
    expect(screen.getByText("a letter").closest("[data-kept]")).toHaveAttribute("data-kept", "true");
    expect(screen.getByText("a number").closest("[data-kept]")).toHaveAttribute("data-kept", "false");
  });
});

describe("Asking for a new password", () => {
  it("does not tell whether the account exists", async () => {
    const server = fakeServer({ "POST /api/auth/forgot-password": { success: true, message: "Anything" } });
    render(<ForgotPasswordPage />);
    type("Email", EMAIL);
    enter("Email");
    expect(await screen.findByText(/If there is an account with this email/)).toBeInTheDocument();
    expect(server.sent("POST /api/auth/forgot-password")).toEqual([{ email: EMAIL }]);
  });

  it("does not claim that an email was sent when nothing was asked", async () => {
    const server = fakeServer({});
    render(<ForgotPasswordPage />);
    type("Email", EMAIL);
    press("Send the link");
    expect(await screen.findByRole("alert")).toHaveTextContent("The email was not sent. Check your connection and try again.");

    server.answers["POST /api/auth/forgot-password"] = refuse(429, "Too many attempts. Please try again later.");
    press("Send the link");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Too many attempts."));
    expect(screen.queryByText(/If there is an account/)).toBeNull();
  });

  it("knows the way with a recovery code", () => {
    render(<ForgotPasswordPage />);
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining(["/reset-password?mode=recovery", "/login"]));
  });
});

describe("Choosing a new password", () => {
  it("works with the link from the email", async () => {
    place.query = `token=${TOKEN}`;
    setCached(cacheKey("session", "/api/auth/me"), { user: { id: "viewer" } });
    const server = fakeServer({ "POST /api/auth/reset-password": { success: true } });
    render(<ResetPasswordPage />);
    expect(screen.queryByLabelText("Email")).toBeNull();
    type("New password", PASSWORD);
    enter("New password");

    expect(await screen.findByText(/signed out on every device/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(server.sent("POST /api/auth/reset-password")).toEqual([{ token: TOKEN, newPassword: PASSWORD }]);
    expect(getCached(cacheKey("session", "/api/auth/me"))).toBeNull();
  });

  it("takes a link that is pasted", async () => {
    const server = fakeServer({ "POST /api/auth/reset-password": refuse(400, "The link is too old") });
    render(<ResetPasswordPage />);
    type("The link from the email", ` https://example.com/reset-password?token=${TOKEN} `);
    type("New password", PASSWORD);
    press("Save the new password");
    expect(await screen.findByRole("alert")).toHaveTextContent("The link is too old");

    type("The link from the email", TOKEN);
    press("Save the new password");
    await waitFor(() => expect(server.sent("POST /api/auth/reset-password")).toHaveLength(2));
    expect(server.sent("POST /api/auth/reset-password")).toEqual([
      { token: TOKEN, newPassword: PASSWORD },
      { token: TOKEN, newPassword: PASSWORD },
    ]);
  });

  it("works with a recovery code", async () => {
    place.query = "mode=recovery";
    const server = fakeServer({ "POST /api/auth/reset-with-recovery-code": { success: true } });
    render(<ResetPasswordPage />);
    press("Save the new password");
    expect(screen.getAllByRole("alert")).toHaveLength(3);

    type("Email", EMAIL);
    type("Recovery code", ` ${CODES[0]} `);
    type("New password", PASSWORD);
    press("Save the new password");
    expect(await screen.findByText(/signed out on every device/)).toBeInTheDocument();
    expect(server.sent("POST /api/auth/reset-with-recovery-code")).toEqual([
      { email: EMAIL, recoveryCode: CODES[0], newPassword: PASSWORD },
    ]);
  });

  it("can go from one way to the other", () => {
    render(<ResetPasswordPage />);
    press("Recovery code");
    expect(screen.getByLabelText("Recovery code", { selector: "input" })).toBeInTheDocument();
    press("Email link");
    expect(screen.getByLabelText("The link from the email")).toBeInTheDocument();
  });
});

describe("Confirming the email", () => {
  it("is done by opening the link, only once", async () => {
    place.query = `token=${TOKEN}`;
    const server = fakeServer({ "POST /api/auth/verify-email": { success: true } });
    const { rerender } = render(<VerifyEmailPage />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Your email is confirmed" })).toBeInTheDocument();
    rerender(<VerifyEmailPage />);
    expect(server.sent("POST /api/auth/verify-email")).toEqual([{ token: TOKEN }]);
    expect(account.refreshUser).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "Open Trackema" })).toHaveAttribute("href", "/");
  });

  it("says why it did not work", async () => {
    place.query = `token=${TOKEN}`;
    fakeServer({ "POST /api/auth/verify-email": refuse(400, "This link is too old, or was used already.") });
    render(<VerifyEmailPage />);
    expect(await screen.findByText(/This link is too old/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your email is not confirmed" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("can be tried again when there was no connection", async () => {
    place.query = `token=${TOKEN}`;
    const server = fakeServer({});
    render(<VerifyEmailPage />);
    await screen.findByText(/Check your connection/);
    server.answers["POST /api/auth/verify-email"] = { success: true };
    press("Try again");
    expect(await screen.findByRole("heading", { name: "Your email is confirmed" })).toBeInTheDocument();
  });

  it("needs a link", () => {
    const server = fakeServer({});
    render(<VerifyEmailPage />);
    expect(screen.getByText(/Open the link from the email/)).toBeInTheDocument();
    expect(server.sent("POST /api/auth/verify-email")).toEqual([]);
  });
});
