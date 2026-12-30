"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { TextBox } from "@/components/ui/text-box";
import { addressAfterSignIn } from "@/lib/client/app-request";
import { ask } from "@/lib/client/ask";
import { useJob } from "@/lib/client/use-job";
import { useAuth } from "./auth-context";
import { AuthForm, AuthPage } from "./auth-page";
import { emailProblem } from "./password";
import { useAppWaiting } from "./use-app-waiting";

const NOTHING = { email: "", password: "" };

export function LoginForm() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const { isBusy, problem, run } = useJob();
  const isAppWaiting = useAppWaiting();
  const [typed, setTyped] = useState(NOTHING);
  const [isTried, setIsTried] = useState(false);

  const problems = {
    email: emailProblem(typed.email),
    password: typed.password ? null : "Type your password.",
  };

  const send = () => {
    if (problems.email || problems.password) return setIsTried(true);
    void run(async () => {
      const { problem } = await ask("/api/auth/login", { body: typed, failed: "You are not signed in." });
      if (problem) return problem;
      await refreshUser();
      // The page stays in memory after it is left
      setTyped(NOTHING);
      setIsTried(false);
      router.replace(addressAfterSignIn());
      router.refresh();
    });
  };

  return (
    <AuthPage
      title="Sign in"
      text={isAppWaiting && "Sign in here to go on to Forgaya."}
      links={
        <>
          <ButtonLink look="quiet" href="/signup">
            Create an account
          </ButtonLink>
          <ButtonLink look="quiet" href="/forgot-password">
            I forgot my password
          </ButtonLink>
          <ButtonLink look="quiet" href="/reset-password?mode=recovery">
            I have a recovery code
          </ButtonLink>
        </>
      }
    >
      <AuthForm action="Sign in" isBusy={isBusy} problem={problem} onSend={send}>
        <TextBox
          label="Email"
          type="email"
          autoComplete="username"
          value={typed.email}
          onChange={(event) => setTyped({ ...typed, email: event.target.value })}
          problem={isTried ? problems.email : null}
        />
        <TextBox
          label="Password"
          type="password"
          autoComplete="current-password"
          value={typed.password}
          onChange={(event) => setTyped({ ...typed, password: event.target.value })}
          problem={isTried ? problems.password : null}
        />
      </AuthForm>
    </AuthPage>
  );
}
