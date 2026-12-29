import { vi } from "vitest";

export interface Call {
  method: string;
  url: string;
  body: unknown;
  /** Saving never ends by itself, so whatever a test sees was there before the server answered. */
  answer: (status: number, body?: object) => void;
}

/**
 * A server for one test. It answers every question from `reads`, and only collects what
 * is sent to be saved.
 */
export function pretendServer(reads: Record<string, () => object>): Call[] {
  const saves: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, { method, body }: RequestInit = {}) => {
      if (method) {
        return new Promise((resolve) =>
          saves.push({
            method,
            url,
            body: body ? JSON.parse(String(body)) : undefined,
            answer: (status, answered = { success: status < 400 }) => resolve(Response.json(answered, { status })),
          })
        );
      }
      if (!reads[url]) throw new Error(`Nothing is known about ${url}`);
      return Response.json({ success: true, data: reads[url]() });
    })
  );
  return saves;
}
