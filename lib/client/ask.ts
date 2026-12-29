import { apiErrorMessage } from "./api-error";

interface Question {
  method?: "GET" | "POST" | "DELETE";
  body?: object;
  /** What did not happen when there is a problem, as a sentence. */
  failed: string;
  /** What to say when no answer came. Without it, `failed` and to look at the connection. */
  noAnswer?: string;
}

export type Answer<T> = { problem: string; data?: undefined } | { problem: null; data: T };

/** Asks the server for something a person waits for. It never throws: a problem comes back in words. */
export async function ask<T = unknown>(url: string, { method = "POST", body, failed, noAnswer }: Question): Promise<Answer<T>> {
  try {
    const response = await fetch(url, {
      method,
      ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const json = await response.json().catch(() => null);
    if (response.ok && json?.success) return { problem: null, data: json.data };
    return { problem: apiErrorMessage(json, `${failed} Please try again.`) };
  } catch {
    return { problem: noAnswer ?? `${failed} Check your connection and try again.` };
  }
}
