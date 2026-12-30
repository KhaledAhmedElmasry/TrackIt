"use client";

import { useCallback, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageLoading } from "@/components/ui/page";
import { keepAppRequest, takeSignedInFor } from "@/lib/client/app-request";
import { ask } from "@/lib/client/ask";
import { leaveTo } from "@/lib/client/leave-to";
import { useJob } from "@/lib/client/use-job";
import { answerAddress } from "@/lib/utils/app-answer";
import { appRequestSchema, type AppRequest } from "@/lib/validations/app-sign-in.schema";
import { useAuth } from "./auth-context";
import { AuthPage } from "./auth-page";

/** Forgaya opened this page to be signed in with the viewer's account. */
export function ConnectApp() {
  const query = useSearchParams().toString();
  const request = appRequestSchema.safeParse(Object.fromEntries(new URLSearchParams(query)));
  if (!request.success) {
    return (
      <AuthPage title="Sign in to Forgaya" text="This address is not complete. Go back to Forgaya and press the button there again." />
    );
  }
  // Another request starts over
  return <Connect key={query} query={query} request={request.data} />;
}

function Connect({ query, request }: { query: string; request: AppRequest }) {
  const router = useRouter();
  const { user, isLoading, refreshUser, logout } = useAuth();
  const { isBusy, problem, run } = useJob();
  const isSignedOut = !user && !isLoading;

  const allow = useCallback(async () => {
    const { problem, data } = await ask<{ redirectTo: string }>("/api/auth/app/allow", {
      body: request,
      failed: "Forgaya is not signed in.",
    });
    if (problem === null) return leaveTo(data.redirectTo);
    // The sign-in here may have ended
    await refreshUser();
    return problem;
    // The request is part of the address, and that starts a new page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, refreshUser]);

  useEffect(() => {
    if (!isSignedOut) return;
    keepAppRequest(query);
    router.replace("/login");
  }, [isSignedOut, query, router]);

  useEffect(() => {
    if (user && takeSignedInFor(query)) void run(allow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, query, allow]);

  const useAnother = async () => {
    keepAppRequest(query);
    await logout();
  };

  if (!user) return <PageLoading />;
  return (
    <AuthPage
      title="Sign in to Forgaya"
      text={
        <>
          Forgaya on this computer will use your account <strong className="wrap-anywhere">{user.email}</strong>. Go on only if
          you have just pressed the button in Forgaya.
        </>
      }
      links={
        <>
          <Button look="quiet" disabled={isBusy} onClick={() => run(useAnother)}>
            Use another account
          </Button>
          <Button look="quiet" disabled={isBusy} onClick={() => leaveTo(answerAddress(request, { error: "access_denied" }))}>
            Not now
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {problem && (
          <Notice icon="warning" isProblem>
            {problem}
          </Notice>
        )}
        <Button isWide isBusy={isBusy} onClick={() => run(allow)}>
          Continue
        </Button>
      </div>
    </AuthPage>
  );
}
