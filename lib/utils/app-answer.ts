import type { AppRequest } from "../validations/app-sign-in.schema";

/** Where the browser has to go back to, with the answer for Forgaya. */
export function answerAddress({ redirect_uri, state }: AppRequest, answer: Record<string, string>): string {
  return `${redirect_uri}?${new URLSearchParams({ ...answer, state })}`;
}
