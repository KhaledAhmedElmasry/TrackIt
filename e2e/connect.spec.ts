import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";
import { expect, PASSWORD, test } from "./viewer";

/** Does what Forgaya does: listens on this computer, and opens the page in the browser. */
async function forgaya(page: Page) {
  const answers: URLSearchParams[] = [];
  const done = new URL("/connect/done", test.info().project.use.baseURL).href;
  const server = createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url!, "http://127.0.0.1");
    if (pathname !== "/signed-in") return res.writeHead(404).end();
    answers.push(searchParams);
    res.writeHead(303, { location: searchParams.has("code") ? done : `${done}?problem=1` }).end();
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));

  const redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}/signed-in`;
  const codeVerifier = randomBytes(32).toString("base64url");
  const state = randomBytes(16).toString("base64url");
  const query = new URLSearchParams({
    response_type: "code",
    client_id: "forgaya",
    redirect_uri: redirectUri,
    state,
    code_challenge: createHash("sha256").update(codeVerifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  return {
    open: () => page.goto(`/connect?${query}`),
    answers,
    /** Changes the code for a sign-in, and says whose account it is. */
    finish: async (request: Page["request"]) => {
      expect(answers).toHaveLength(1);
      expect(answers[0].get("state")).toBe(state);
      const answer = await request.post("/api/auth/app/session", {
        data: { code: answers[0].get("code"), codeVerifier, redirectUri },
      });
      expect(answer.status()).toBe(200);
      return (await answer.json()).data.user.email as string;
    },
    close: () => new Promise((closed) => server.close(closed)),
  };
}

test("Forgaya signs in with one press for somebody who is signed in", async ({ page, viewer, playwright, baseURL }) => {
  const app = await forgaya(page);
  await app.open();
  await expect(page.getByText(viewer.address)).toBeVisible();
  await viewer.picture("connect-forgaya");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "You are signed in to Forgaya" })).toBeVisible();
  await viewer.picture("connected-forgaya");

  // Forgaya shares nothing with the browser
  const own = await playwright.request.newContext({ baseURL, ignoreHTTPSErrors: true });
  expect(await app.finish(own)).toBe(viewer.address);
  expect((await own.get("/api/sync")).status()).toBe(200);
  await own.dispose();
  await app.close();
});

test("Forgaya signs in by itself after signing in here first", async ({ page, viewer }) => {
  await page.context().clearCookies();
  const app = await forgaya(page);
  await app.open();
  await expect(page.getByText("Sign in here to go on to Forgaya.")).toBeVisible();
  await viewer.picture("sign-in-for-forgaya");
  await page.getByLabel("Email").fill(viewer.address);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "You are signed in to Forgaya" })).toBeVisible();
  expect(app.answers[0].get("code")).toBeTruthy();
  await app.close();
});

test("Forgaya hears that the viewer does not want to", async ({ page, viewer }) => {
  const app = await forgaya(page);
  await app.open();
  await expect(page.getByText(viewer.address)).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("heading", { name: "Forgaya is not signed in" })).toBeVisible();
  expect(app.answers[0].get("error")).toBe("access_denied");
  await app.close();
});
