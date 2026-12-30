"use client";

import { useSearchParams } from "next/navigation";
import { AuthPage } from "./auth-page";

/** Forgaya sends the browser here when it has its answer. */
export function AppConnected() {
  return useSearchParams().has("problem") ? (
    <AuthPage title="Forgaya is not signed in" text="Go back to Forgaya and press the button there again." />
  ) : (
    <AuthPage title="You are signed in to Forgaya" text="You can close this page and go back to Forgaya." />
  );
}
