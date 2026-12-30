"use client";

import { useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PageLoading } from "@/components/ui/page";
import { TextBox } from "@/components/ui/text-box";
import { BRAND } from "@/lib/brand";
import { addressAfterSignIn } from "@/lib/client/app-request";
import { ask } from "@/lib/client/ask";
import { useJob } from "@/lib/client/use-job";
import { useAuth } from "./auth-context";
import { AuthForm, AuthPage } from "./auth-page";
import { emailProblem, NewPassword, newPasswordProblem } from "./password";
import { RecoveryCodes } from "./recovery-codes";

const NOTHING = { username: "", email: "", password: "" };

export function SignupForm() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const { isBusy, problem, run } = useJob();
  const [typed, setTyped] = useState(NOTHING);
  const [isTried, setIsTried] = useState(false);
  /** Of the new account, until the viewer saved them. */
  const [codes, setCodes] = useState<string[] | "saved" | null>(null);

  // The page stays in memory after it is left, and starts over the next time. Codes that
  // are not saved yet stay in it.
  useLayoutEffect(() => () => setCodes((codes) => (codes === "saved" ? null : codes)), []);

  const problems = {
    username: typed.username.trim().length === 1 ? "A name needs 2 characters or more." : null,
    email: emailProblem(typed.email),
    password: newPasswordProblem(typed.password),
  };

  const send = () => {
    if (Object.values(problems).some(Boolean)) return setIsTried(true);
    void run(async () => {
      const { email, password, username } = typed;
      const { problem, data } = await ask<{ recoveryCodes: string[] }>("/api/auth/signup", {
        body: { email, password, username: username.trim() || undefined },
        failed: "The account was not created.",
      });
      if (problem !== null) return problem;
      // The rest of the site hears of the account only after the codes, so nothing comes over them
      setCodes(data.recoveryCodes);
      setTyped(NOTHING);
      setIsTried(false);
    });
  };

  const goOn = async () => {
    setCodes("saved");
    await refreshUser();
    router.replace(addressAfterSignIn());
    router.refresh();
  };

  if (codes === "saved") return <PageLoading />;
  if (codes) {
    return (
      <AuthPage title="Your account is ready" text="Save your recovery codes first.">
        <RecoveryCodes codes={codes} onDone={goOn} />
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title="Create an account"
      text={BRAND.description}
      links={
        <ButtonLink look="quiet" href="/login">
          I have an account already
        </ButtonLink>
      }
    >
      <AuthForm action="Create account" isBusy={isBusy} problem={problem} onSend={send}>
        <TextBox
          label="Name (optional)"
          autoComplete="nickname"
          maxLength={30}
          value={typed.username}
          onChange={(event) => setTyped({ ...typed, username: event.target.value })}
          problem={isTried ? problems.username : null}
        />
        <TextBox
          label="Email"
          type="email"
          autoComplete="email"
          value={typed.email}
          onChange={(event) => setTyped({ ...typed, email: event.target.value })}
          problem={isTried ? problems.email : null}
        />
        <NewPassword
          label="Password"
          value={typed.password}
          onChange={(password) => setTyped({ ...typed, password })}
          problem={isTried ? problems.password : null}
        />
      </AuthForm>
    </AuthPage>
  );
}
