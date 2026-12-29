import { vi } from "vitest";

type Answer = { status?: number } & Record<string, unknown>;
type Answers = Record<string, Answer | (() => Answer | Promise<Answer>)>;

/** Answers calls such as "POST /api/keys" with what the test says, and remembers what was sent. */
export function fakeServer(answers: Answers) {
  const sent: Array<{ call: string; body: unknown }> = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    const call = `${options?.method ?? "GET"} ${String(url)}`;
    sent.push({ call, body: options?.body ? JSON.parse(String(options.body)) : undefined });
    const answer = answers[call];
    if (!answer) throw new TypeError(`Nobody answers ${call}`);
    const { status = 200, ...body } = typeof answer === "function" ? await answer() : answer;
    return new Response(JSON.stringify(body), { status });
  });
  return {
    answers,
    /** What was sent with every call of this kind. */
    sent: (call: string) => sent.filter((one) => one.call === call).map(({ body }) => body),
  };
}

export const refuse = (status: number, message: string, code = "VALIDATION_ERROR") => ({
  status,
  success: false,
  error: { code, message },
});
