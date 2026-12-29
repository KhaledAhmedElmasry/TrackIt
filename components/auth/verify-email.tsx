"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageLoading } from "@/components/ui/page";
import { BRAND } from "@/lib/brand";
import { ask } from "@/lib/client/ask";
import { useAuth } from "./auth-context";
import { AuthPage } from "./auth-page";

type Step = "waiting" | "confirmed" | { problem: string };

/** Confirms the email of an account, once its link is opened. */
export function VerifyEmail() {
  const token = useSearchParams().get("token");
  // Another link starts over
  return <Confirmation key={token} token={token} />;
}

function Confirmation({ token }: { token: string | null }) {
  const { user, refreshUser } = useAuth();
  const [step, setStep] = useState<Step>("waiting");
  const sent = useRef<string | null>(null);

  const confirm = useCallback(async () => {
    const { problem } = await ask("/api/auth/verify-email", { body: { token }, failed: "The email was not confirmed." });
    setStep(problem ? { problem } : "confirmed");
    if (!problem) await refreshUser();
  }, [token, refreshUser]);

  // A link works once, and this can run again when the page comes back
  useEffect(() => {
    if (!token || sent.current === token) return;
    sent.current = token;
    void confirm();
  }, [token, confirm]);

  const home = (
    <ButtonLink href="/" isWide>
      Open {BRAND.name}
    </ButtonLink>
  );
  if (!token) {
    return (
      <AuthPage title="Confirm your email" text="Open the link from the email that we sent you.">
        {home}
      </AuthPage>
    );
  }
  if (step === "waiting") return <PageLoading />;
  if (step === "confirmed") {
    return (
      <AuthPage title="Your email is confirmed" text="Your account stays, and you can get a new password by email.">
        {home}
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Your email is not confirmed" text={step.problem}>
      <div className="flex flex-col gap-3">
        <ButtonLink isWide href={user ? "/" : "/login"}>
          {user ? "Ask for a new email" : "Sign in"}
        </ButtonLink>
        <Button
          look="second"
          isWide
          onClick={() => {
            setStep("waiting");
            void confirm();
          }}
        >
          Try again
        </Button>
      </div>
    </AuthPage>
  );
}
