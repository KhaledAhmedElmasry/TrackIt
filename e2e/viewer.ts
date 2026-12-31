import { expect, test as base, type Locator, type Page, type TestInfo } from "@playwright/test";
import { MongoClient, type Db } from "mongodb";
import type { NotificationDocument, TrackedItemDocument } from "../lib/models/types";
import { DATABASE, SITE } from "./addresses";
import { drawPicture } from "./pictures";
import type { Rule } from "./server/between";

export const PASSWORD = "made-up-pass-1";
/** Presses that the browser keeps until the site has saved them. See lib/client/outbox.ts. */
const WAITING = "|waiting|";

type Marks = Pick<TrackedItemDocument, "status" | "watchedEpisodes"> & Partial<TrackedItemDocument>;

export const watching = (...ranges: Array<[number, number]>): Marks => ({
  status: "currently_watching",
  watchedEpisodes: [{ season: 1, ranges }],
});

/** A made-up viewer in front of the site, and the few things a test does around them. */
export class Viewer {
  private email = "";

  constructor(
    readonly page: Page,
    private readonly db: Db,
    private readonly info: TestInfo
  ) {}

  /** The email of the account. */
  get address() {
    return this.email;
  }

  async signUp() {
    await this.db.collection("rate_limits").deleteMany({});
    this.email = `viewer-${Date.now()}@example.com`;
    await this.send("/api/auth/signup", { email: this.email, password: PASSWORD });
    await this.send("/api/keys", { keyType: "tmdb", key: "made-up-tmdb-key-0001" });
    await this.db.collection("users").updateOne({ email: this.email }, { $set: { isVerified: true } });
  }

  /** Puts a title on the lists, and writes the marks straight into the database. */
  async has(mediaType: "tv" | "movie", tmdbId: number, marks?: Marks) {
    const answer = await this.page.request.get(`/api/tmdb/title?id=${tmdbId}&type=${mediaType}`);
    const { title, posterPath, yearRange } = (await answer.json()).data.details;
    await this.send("/api/tracking", { tmdbId, mediaType, title, posterPath, yearRange });
    if (marks) await this.items().updateOne(await this.key(tmdbId), { $set: marks });
  }

  /** What the database holds, which is what every other device would show. */
  async saved(tmdbId: number) {
    const item = await this.items().findOne(await this.key(tmdbId));
    if (!item) return null;
    const { status, watchedEpisodes, rating, notify, override } = item;
    return { status, watchedEpisodes: watchedEpisodes ?? [], rating, notify, override };
  }

  async expectWatched(tmdbId: number, ...ranges: Array<[number, number]>) {
    await expect.poll(async () => (await this.saved(tmdbId))?.watchedEpisodes).toEqual([{ season: 1, ranges }]);
  }

  /** Waits until no press waits for the site any more. */
  async settles(timeout = 15_000) {
    const waiting = () =>
      this.page.evaluate((mark) => Object.keys(localStorage).filter((key) => key.includes(mark)), WAITING);
    await expect.poll(waiting, { timeout }).toEqual([]);
  }

  /** Makes the site slow, broken or silent from now on. */
  async site(...rules: Rule[]) {
    await fetch(`${SITE}/__rules`, { method: "POST", body: JSON.stringify(rules) });
  }

  /** Announces new episodes, as the daily check does. */
  async hears(...news: Array<Pick<NotificationDocument, "tmdbId" | "title" | "message" | "createdAt">>) {
    const user = await this.db.collection("users").findOne({ email: this.email });
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await this.db.collection<NotificationDocument>("notifications").insertMany(
      news.map((one) => ({
        ...one,
        userId: user!._id,
        mediaType: "tv",
        type: "new_episode",
        link: `/title/tv/${one.tmdbId}`,
        read: false,
        expiresAt,
      }))
    );
  }

  /** Keeps a picture of the screen, to look at after the run. Everything has to fit into the window. */
  async picture(name: string, fullPage = false) {
    // A page that is still sliding in stands beside its place
    await this.isStill(name);
    const width = await this.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(width[0], `${name} is wider than the window`).toBeLessThanOrEqual(width[1]);
    if (fullPage) expect(await this.page.evaluate(partOfTheWindow), `${name} leaves the window empty`).toBeGreaterThan(0.9);
    expect(await lasting(() => this.page.evaluate(whatSticksOut)), `what does not fit on ${name}`).toEqual([]);
    expect.soft(await lasting(() => this.page.evaluate(offTheEdge)), `what does not start on the left edge of ${name}`).toEqual([]);
    expect.soft(await this.covered(), `what something lies over on ${name}`).toEqual([]);
    await this.isStill(name);
    expect.soft(await lasting(() => this.hardToRead()), `words that are hard to read on ${name}`).toEqual([]);
    await this.postersAreShown(name);
    if (fullPage) {
      // The browser waits with what is further down until somebody scrolls there
      await this.page.evaluate(() => document.querySelectorAll("img").forEach((img) => (img.loading = "eager")));
      await this.postersAreShown(name, true);
    }
    await this.page.screenshot({ path: `pictures/${this.info.project.name}/${name}.png`, fullPage, animations: "disabled" });
  }

  private async isStill(name: string) {
    // Twice, because what was just pressed may only be about to move
    for (let look = 0; look < 2; look++) {
      await this.page.waitForTimeout(60);
      await expect.poll(() => this.page.evaluate(isMoving), { message: `${name} is still moving` }).toBe(false);
    }
  }

  /**
   * Buttons and links under something that does not scroll. In a wide window that may never
   * happen. On a phone the page goes on under the menu, but at its end nothing may be left there.
   */
  private async covered(): Promise<string[]> {
    const { start, end, step } = await this.page.evaluate(() => ({
      start: window.scrollY,
      end: document.documentElement.scrollHeight - window.innerHeight,
      step: Math.round(window.innerHeight / 3),
    }));
    const places = [end];
    if (this.page.viewportSize()!.width >= 768) for (let at = 0; at < end; at += step) places.push(at);
    const found: string[] = [];
    for (const place of places) {
      await this.page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), place);
      found.push(...(await this.page.evaluate(underSomething)));
    }
    await this.page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), start);
    return [...new Set(found)];
  }

  /**
   * Words with too little contrast to what lies behind them. The screen is pictured without its
   * words, because glass, glows and posters lie behind them in many layers.
   */
  private async hardToRead(): Promise<string[]> {
    const words = await this.page.evaluate(shownWords);
    const style = await this.page.addStyleTag({
      content: "*, ::placeholder { color: transparent !important; transition: none !important; animation: none !important }",
    });
    const behind = await this.page.screenshot({ scale: "css" });
    await style.evaluate((element) => (element as Element).remove());
    return this.page.evaluate(tooFaint, { words, behind: behind.toString("base64") });
  }

  /** Reads the words as the eye does: from a picture of them, whatever their styles say. */
  async canRead(words: Locator) {
    const picture = await words.screenshot({ animations: "disabled" });
    const contrast = await this.page.evaluate(contrastOf, picture.toString("base64"));
    expect(contrast, `how well “${await words.textContent()}” can be read`).toBeGreaterThan(4.5);
  }

  /** Every poster in the window has arrived, or on the whole page. */
  private async postersAreShown(name: string, wholePage = false) {
    const missing = () =>
      this.page.evaluate(
        (all) =>
          [...document.querySelectorAll("img")]
            .filter((img) => {
              const { top, bottom, left, right, width } = img.getBoundingClientRect();
              const isBeside = right < 0 || left > window.innerWidth;
              return width > 0 && !isBeside && (all || (bottom > 0 && top < window.innerHeight));
            })
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.src),
        wholePage
      );
    await expect.poll(missing, { message: `posters that do not show on ${name}` }).toEqual([]);
  }

  private items() {
    return this.db.collection<TrackedItemDocument>("tracked_items");
  }

  private async key(tmdbId: number) {
    const user = await this.db.collection("users").findOne({ email: this.email });
    return { userId: user!._id, tmdbId };
  }

  private async send(path: string, data: object) {
    const answer = await this.page.request.post(path, { data });
    expect(answer.ok(), `${path} answered ${answer.status()}`).toBe(true);
  }
}

/** What is still wrong after a moment. Safari does not tell of each thing that is on its way to its place. */
async function lasting(look: () => Promise<string[]>): Promise<string[]> {
  let found = await look();
  for (let again = 0; again < 4 && found.length > 0; again++) {
    await new Promise((done) => setTimeout(done, 200));
    found = await look();
  }
  return found;
}

/** In the browser: the contrast between the lightest and the darkest place of a picture, from 1 to 21. */
async function contrastOf(picture: string): Promise<number> {
  const bytes = Uint8Array.from(atob(picture), (letter) => letter.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
  canvas.drawImage(image, 0, 0);
  const { data } = canvas.getImageData(0, 0, image.width, image.height);
  const part = (at: number) => {
    const share = data[at] / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  let [darkest, lightest] = [1, 0];
  for (let at = 0; at < data.length; at += 4) {
    const light = 0.2126 * part(at) + 0.7152 * part(at + 1) + 0.0722 * part(at + 2);
    darkest = Math.min(darkest, light);
    lightest = Math.max(lightest, light);
  }
  return (lightest + 0.05) / (darkest + 0.05);
}

interface Words {
  text: string;
  /** As the browser says it, in any notation. */
  color: string;
  /** What the elements around it let through. */
  opacity: number;
  /** Large words need less contrast. */
  needs: number;
  box: [x: number, y: number, width: number, height: number];
}

/** In the browser: the words in the window that nothing covers. */
function shownWords(): Words[] {
  const found: Words[] = [];
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const text = node.textContent?.trim();
    const element = node.parentElement!;
    if (!text || element.closest(".sr-only, script, style, :disabled")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const { x, y, width, height } = range.getClientRects()[0] ?? new DOMRect();
    if (width < 2 || height < 2) continue;
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    // A link that reaches over its whole card lies over the words of the card
    const isCovered = !top || !(element.contains(top) || top.contains(element) || top.closest("li")?.contains(element));
    // A list that scrolls cuts the option at its edge, and half a word lies on nothing of its own
    const list = element.closest("[role=listbox]")?.getBoundingClientRect();
    const isCut = list !== undefined && (y < list.top || y + height > list.bottom);
    // A phone lets the page fade out above its menu, until it is scrolled up from there
    const fade = document.querySelector(".fixed > .bg-linear-to-t")?.getBoundingClientRect();
    const isFading = fade !== undefined && fade.height > 0 && y + height > fade.top && !element.closest("nav");
    if (isCovered || isCut || isFading || underMessage(x, y)) continue;
    const { color, fontSize, fontWeight } = getComputedStyle(element);
    const isLarge = parseFloat(fontSize) >= (Number(fontWeight) >= 700 ? 18.66 : 24);
    let opacity = 1;
    for (let up: Element | null = element; up; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity);
    // It only shows with the mouse or the keyboard on its row
    if (opacity < 0.1) continue;
    found.push({ text: text.slice(0, 40), color, opacity, needs: isLarge ? 3 : 4.5, box: [x, y, width, height] });
  }
  return found;

  /** A message lies there until somebody closes it. */
  function underMessage(x: number, y: number): boolean {
    return [...document.querySelectorAll("[role=alert].fixed > *")].some((message) => {
      const { left, right, top, bottom } = message.getBoundingClientRect();
      return x < right && x > left - 40 && y < bottom + 20 && y > top - 20 && !message.contains(document.elementFromPoint(x, y));
    });
  }
}

/** In the browser: which of the words can hardly be told from the picture behind them. */
async function tooFaint({ words, behind }: { words: Words[]; behind: string }): Promise<string[]> {
  const bytes = Uint8Array.from(atob(behind), (letter) => letter.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true })!;
  canvas.drawImage(image, 0, 0);
  const one = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;

  const light = ([r, g, b]: number[]) => {
    const part = (value: number) => (value <= 10 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
  };
  const found: string[] = [];
  for (const { text, color, opacity, needs, box } of words) {
    one.clearRect(0, 0, 1, 1);
    one.fillStyle = color;
    one.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = one.getImageData(0, 0, 1, 1).data;
    const alpha = (a / 255) * opacity;
    const [x, y, width, height] = box.map(Math.round);
    const { data } = canvas.getImageData(x, y, Math.max(1, width), Math.max(1, height));
    const contrasts: number[] = [];
    for (let at = 0; at < data.length; at += 4 * 7) {
      const back = [data[at], data[at + 1], data[at + 2]];
      const front = [r, g, b].map((value, i) => value * alpha + back[i] * (1 - alpha));
      const [dark, bright] = [light(back), light(front)].sort((one, other) => one - other);
      contrasts.push((bright + 0.05) / (dark + 0.05));
    }
    // A few bright spots of a picture do not hide a word
    const contrast = contrasts.sort((one, other) => one - other)[Math.floor(contrasts.length / 10)];
    if (contrast < needs) found.push(`${text}: ${contrast.toFixed(1)}, needs ${needs}`);
  }
  return [...new Set(found)];
}

/** In the browser: something is on its way to its place. What turns until an answer comes does not count. */
function isMoving(): boolean {
  return document
    .getAnimations()
    .some((one) => (one.playState === "running" || one.pending) && one.effect?.getComputedTiming().endTime !== Infinity);
}

/** In the browser: words and buttons that leave the window, are cut off without a sign, or are too small to press. */
function whatSticksOut(): string[] {
  const found: string[] = [];
  const isShown = (element: Element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  for (const element of document.querySelectorAll<HTMLElement>("h1, h2, p, a, button, input, li, label")) {
    if (!isShown(element) || element.closest(".sr-only, [aria-hidden=true]")) continue;
    const { left, right, width, height } = element.getBoundingClientRect();
    // What slides sideways under the finger may go on beside the window
    const isInRow = element.closest(".overflow-x-auto") !== null;
    const name = `${element.tagName} ${(element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 50)}`;
    if (width < 2 || height < 2) continue;
    if (!isInRow && (left < -1 || right > window.innerWidth + 1)) found.push(`${name}: from ${Math.round(left)} to ${Math.round(right)}`);
    const style = getComputedStyle(element);
    const isMeant = style.textOverflow === "ellipsis" || style.webkitLineClamp !== "none";
    if (!isMeant && style.overflowX === "hidden" && element.scrollWidth > element.clientWidth + 1) found.push(`${name}: cut off`);
    if (style.display !== "inline" && /^(H1|H2|P)$/.test(element.tagName)) found.push(...brokenWords(element));
    if (element.matches("button, a") && !isInWords(element)) {
      const needed = window.innerWidth < 768 ? 44 : 28;
      // A link can reach over the whole card around it
      const isWider = getComputedStyle(element, "::after").position === "absolute";
      if (!isWider && (width < needed - 0.5 || height < needed - 0.5)) found.push(`${name}: ${Math.round(width)} by ${Math.round(height)}`);
    }
  }
  return found;

  /** A link in a sentence is as high as its line. */
  function isInWords(element: Element): boolean {
    return getComputedStyle(element).display === "inline";
  }

  /** A name in too narrow a place breaks in the middle of a word. Only a very long word may. */
  function brokenWords(element: Element): string[] {
    const broken: string[] = [];
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      for (const { 0: word, index } of (text.textContent ?? "").matchAll(/\p{L}+/gu)) {
        if (word.length > 16) continue;
        const range = document.createRange();
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1) broken.push(`${word}: broken in two`);
      }
    }
    return broken;
  }
}

/** In the browser: the buttons and links of the page that something else lies over. */
function underSomething(): string[] {
  if (document.querySelector("dialog[open], [role=listbox]")) return [];
  const found: string[] = [];
  for (const element of document.querySelectorAll<HTMLElement>("main button, main a, footer a")) {
    if (!element.checkVisibility() || element.closest("[inert], .overflow-x-auto")) continue;
    const { left, top, width, height } = element.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    if (y < 0 || y > window.innerHeight || width < 2) continue;
    const front = document.elementFromPoint(x, y);
    // A mark on a card lies over the link of the card, and belongs to it
    if (front?.closest("[role=alert]")) continue;
    if (front && !element.contains(front) && !front.contains(element) && !element.closest("li, label")?.contains(front)) {
      found.push(`${(element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40)}, under ${front.closest("nav, [class*=fixed]")?.tagName ?? front.tagName}`);
    }
  }
  return found;
}

/** In the browser: titles, boxes and rows of a phone that do not start on the one left edge of the page. */
function offTheEdge(): string[] {
  const page = document.querySelector("main");
  if (!page || window.innerWidth >= 768) return [];
  const edge = page.getBoundingClientRect().left;
  const found: string[] = [];
  for (const element of page.querySelectorAll<HTMLElement>("h1, h2, .raised, .pressed, .picture")) {
    if (!element.checkVisibility() || element.closest(".sr-only")) continue;
    // Only what stands on the page itself, and the first of several beside each other
    if (element.closest(".overflow-x-auto") || element.parentElement?.closest(".raised, .pressed, .picture, li:not(:first-child)")) continue;
    const { left, right, width } = element.getBoundingClientRect();
    const isWide = width > window.innerWidth / 2;
    if (isWide ? Math.abs(left - edge) > 1.5 : left < edge - 1.5) {
      found.push(`${element.tagName} ${(element.textContent ?? "").trim().slice(0, 30)}: from ${Math.round(left)} to ${Math.round(right)}, not ${edge}`);
    }
  }
  return found;
}

/** In the browser: how far to the right a page reaches, where 1 is the whole window. */
function partOfTheWindow(): number {
  return (document.querySelector("footer")?.getBoundingClientRect().right ?? 0) / window.innerWidth;
}

/** What an episode button showed since the page opened, so a mark that blinks is caught. */
export async function watchEpisode(page: Page, episode: number) {
  await page.addInitScript((label) => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const state = document.querySelector(`[aria-label^="${label},"]`)?.getAttribute("aria-pressed");
      if (state && seen.at(-1) !== state) seen.push(state);
      requestAnimationFrame(look);
    };
    look();
  }, `Episode ${episode}`);
  return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

export const test = base.extend<{ viewer: Viewer }, { db: Db }>({
  db: [
    async ({}, provide) => {
      const client = await MongoClient.connect(DATABASE.uri);
      await provide(client.db(DATABASE.name));
      await client.close();
    },
    { scope: "worker" },
  ],

  viewer: async ({ page, db }, provide, info) => {
    const outside: string[] = [];
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    // Nothing may leave this computer. Posters are drawn here
    await page.context().route(
      (url) => !["localhost", "127.0.0.1"].includes(url.hostname),
      (route) => {
        const address = route.request().url();
        if (address.startsWith("https://image.tmdb.org/")) {
          return route.fulfill({ contentType: "image/svg+xml", body: drawPicture(address) });
        }
        outside.push(address);
        return route.abort();
      }
    );

    const viewer = new Viewer(page, db, info);
    await viewer.site();
    await viewer.signUp();
    await provide(viewer);
    await viewer.site();
    expect(outside, "addresses outside this computer").toEqual([]);
    expect(problems, "errors on the page").toEqual([]);
  },
});

export { expect };
