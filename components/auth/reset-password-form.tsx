"use client";

import { useLayoutEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { TextBox } from "@/components/ui/text-box";
import { ask } from "@/lib/client/ask";
import { clearCache } from "@/lib/client/cache";
import { useJob } from "@/lib/client/use-job";
import { AuthForm, AuthPage } from "./auth-page";
import { emailProblem, NewPassword, newPasswordProblem } from "./password";

const WAYS = [
  { value: "link", label: "Email link" },
  { value: "code", label: "Recovery code" },
] as const;
const NOTHING = { link: "", email: "", code: "", password: "" };

/** From the whole link of the email, or only from its last part. */
const tokenIn = (link: string) => /[?&]token=([^&\s]+)/.exec(link)?.[1] ?? link.trim();

export function ResetPasswordForm() {
  const asked = useSearchParams();
  const token = asked.get("token");
  const { isBusy, problem, run } = useJob();
  const [way, setWay] = useState<"link" | "code">(!token && asked.get("mode") === "recovery" ? "code" : "link");
  const [typed, setTyped] = useState(NOTHING);
  const [isTried, setIsTried] = useState(false);
  const [isDone, setIsDone] = useState(false);

  // The page stays in memory after it is left, and starts over the next time
  useLayoutEffect(() => () => setIsDone(false), []);

  const problems =
    way === "link"
      ? {
          link: token || typed.link.trim() ? null : "Paste the link from the email.",
          password: newPasswordProblem(typed.password),
        }
      : {
          email: emailProblem(typed.email),
          code: typed.code.trim() ? null : "Type one of your recovery codes.",
          password: newPasswordProblem(typed.password),
        };
  const problemOf = (box: keyof typeof typed) => (isTried ? (problems as Partial<typeof typed>)[box] : null);

  const send = () => {
    if (Object.values(problems).some(Boolean)) return setIsTried(true);
    void run(async () => {
      const newPassword = typed.password;
      const failed = "The password was not changed.";
      const { problem } =
        way === "link"
          ? await ask("/api/auth/reset-password", { body: { token: token ?? tokenIn(typed.link), newPassword }, failed })
          : await ask("/api/auth/reset-with-recovery-code", {
              body: { email: typed.email.trim(), recoveryCode: typed.code.trim(), newPassword },
              failed,
            });
      if (problem) return problem;
      // It signs out every device, so this one forgets who was signed in too
      clearCache();
      setTyped(NOTHING);
      setIsDone(true);
    });
  };

  if (isDone) {
    return (
      <AuthPage
        title="Your password is changed"
        text="You are signed out on every device. Sign in with your new password."
      >
        <ButtonLink href="/login" isWide>
          Sign in
        </ButtonLink>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title="Choose a new password"
      links={
        <>
          <ButtonLink look="quiet" href="/forgot-password">
            Send me a new link
          </ButtonLink>
          <ButtonLink look="quiet" href="/login">
            Back to sign in
          </ButtonLink>
        </>
      }
    >
      <Choice
        label="How to prove that it is you"
        options={WAYS}
        value={way}
        onChange={(way) => {
          setWay(way);
          setIsTried(false);
        }}
      />
      <AuthForm action="Save the new password" isBusy={isBusy} problem={problem} onSend={send}>
        {way === "link" && !token && (
          <TextBox
            label="The link from the email"
            autoComplete="off"
            spellCheck={false}
            value={typed.link}
            onChange={(event) => setTyped({ ...typed, link: event.target.value })}
            problem={problemOf("link")}
          />
        )}
        {way === "code" && (
          <>
            <TextBox
              label="Email"
              type="email"
              autoComplete="username"
              value={typed.email}
              onChange={(event) => setTyped({ ...typed, email: event.target.value })}
              problem={problemOf("email")}
            />
            <TextBox
              label="Recovery code"
              hint="Like XXXX-XXXX-XXXX. Each code works once."
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={typed.code}
              onChange={(event) => setTyped({ ...typed, code: event.target.value })}
              problem={problemOf("code")}
            />
          </>
        )}
        <NewPassword
          label="New password"
          value={typed.password}
          onChange={(password) => setTyped({ ...typed, password })}
          problem={problemOf("password")}
        />
      </AuthForm>
    </AuthPage>
  );
}
