"use client";

import { useAuth } from "@/components/auth/auth-context";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Page, PageLoading } from "@/components/ui/page";
import { About } from "./about";
import { Account } from "./account";
import { Library } from "./library-file";
import { Block, Part } from "./part";
import { TmdbKey } from "./tmdb-key";

/** One block, in the middle of a window that is wider than the block reads well. */
export function Settings() {
  const { user, isLoading } = useAuth();

  return (
    <div className="mx-auto w-full max-w-[1240px]">
      <Page title="Settings">
        {isLoading && <PageLoading />}
        {!isLoading && !user && (
          <EmptyState title="You are not signed in" text="Your lists and your settings belong to your account.">
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/login">Sign in</ButtonLink>
              <ButtonLink look="second" href="/signup">
                Create an account
              </ButtonLink>
            </div>
          </EmptyState>
        )}
        <Block>
          {user && (
            // Another account starts over
            <div key={user.id}>
              <Account user={user} />
              <Part title="Names and posters">
                <TmdbKey user={user} />
              </Part>
              <Library />
            </div>
          )}
          <About />
        </Block>
      </Page>
    </div>
  );
}
