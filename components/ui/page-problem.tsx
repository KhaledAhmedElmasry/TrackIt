"use client";

import { useEffect } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { Button, ButtonLink } from "./button";

/** What the framework gives to the page that takes the place of a broken one. */
export interface PageProblemProps {
  error: unknown;
  retry: () => void;
}

/** In place of a page that broke. What broke is only for the console. */
export function PageProblem({ error, retry }: PageProblemProps) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto w-full max-w-[448px]">
      <AuthPage title="This page could not be shown" text="Something in it broke. Try again, or go on from Home.">
        <div className="flex flex-col gap-3">
          <Button isWide onClick={retry}>
            Try again
          </Button>
          <ButtonLink isWide look="second" href="/">
            Open Home
          </ButtonLink>
        </div>
      </AuthPage>
    </div>
  );
}
