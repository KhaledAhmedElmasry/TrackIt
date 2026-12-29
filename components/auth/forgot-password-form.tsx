"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { TextBox } from "@/components/ui/text-box";
import { ask } from "@/lib/client/ask";
import { useJob } from "@/lib/client/use-job";
import { AuthForm, AuthPage } from "./auth-page";
import { emailProblem } from "./password";

export function ForgotPasswordForm() {
  const { isBusy, problem, run } = useJob();
  const [email, setEmail] = useState("");
  const [isTried, setIsTried] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const send = () => {
    if (emailProblem(email)) return setIsTried(true);
    setIsSent(false);
    void run(async () => {
      const { problem } = await ask("/api/auth/forgot-password", {
        body: { email: email.trim() },
        failed: "The email was not sent.",
      });
      if (problem) return problem;
      setIsSent(true);
    });
  };

  return (
    <AuthPage
      title="Forgot your password?"
      text="We send you an email with a link to choose a new one. The link works for 30 minutes."
      links={
        <>
          <ButtonLink look="quiet" href="/reset-password?mode=recovery">
            Use a recovery code instead
          </ButtonLink>
          <ButtonLink look="quiet" href="/login">
            Back to sign in
          </ButtonLink>
        </>
      }
    >
      <AuthForm action={isSent ? "Send it again" : "Send the link"} isBusy={isBusy} problem={problem} onSend={send}>
        <TextBox
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          problem={isTried ? emailProblem(email) : null}
        />
        {isSent && (
          // The same words for every address, so nobody learns who has an account
          <Notice icon="mail">
            If there is an account with this email, and the email was confirmed, the link is on its way. Look in your spam folder
            too.
          </Notice>
        )}
      </AuthForm>
    </AuthPage>
  );
}
