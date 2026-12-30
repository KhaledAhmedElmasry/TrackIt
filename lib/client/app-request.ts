/**
 * Forgaya Waits for a Sign-in
 *
 * Forgaya opened /connect, and the viewer has to sign in first. This tab remembers it, on
 * the way over any page that signs in, and goes back there after.
 */

const KEY = "trackema|app-request";
/** Forgaya does not wait longer either. */
const KEPT_MS = 10 * 60 * 1000;

interface Waiting {
  query: string;
  keptAt: number;
  /** The viewer signed in for this, so they are not asked a second time. */
  isSignedIn: boolean;
}

function read(): Waiting | null {
  try {
    const waiting: Waiting | null = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return waiting && Date.now() - waiting.keptAt < KEPT_MS ? waiting : null;
  } catch {
    return null;
  }
}

function keep(waiting: Waiting): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(waiting));
  } catch {
    // Without storage the viewer lands on Home, and presses the button in Forgaya again
  }
}

export const keepAppRequest = (query: string) => keep({ query, keptAt: Date.now(), isSignedIn: false });

export const isAppWaiting = () => read() !== null;

/** Where to go after signing in: back to Forgaya's request, or Home. */
export function addressAfterSignIn(): string {
  const waiting = read();
  if (!waiting) return "/";
  keep({ ...waiting, isSignedIn: true });
  return `/connect?${waiting.query}`;
}

/** Whether the viewer has just signed in for this request. It says so only once. */
export function takeSignedInFor(query: string): boolean {
  const waiting = read();
  if (waiting?.query !== query || !waiting.isSignedIn) return false;
  sessionStorage.removeItem(KEY);
  return true;
}
