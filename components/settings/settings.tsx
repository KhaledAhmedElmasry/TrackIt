"use client";

import { useAuth } from "@/components/auth/auth-context";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Page, PageLoading } from "@/components/ui/page";
import { About } from "./about";
import { Account } from "./account";
import { DeleteAccount } from "./delete-account";
import { LibraryFile } from "./library-file";
import { NewCodes } from "./new-codes";
import { TmdbKey } from "./tmdb-key";

export function Settings() {
  const { user, isLoading } = useAuth();

  return (
    <Page title="Settings">
      {isLoading && <PageLoading />}
      {!isLoading && !user && (
        <EmptyState icon="settings" title="You are not signed in" text="Your lists and your settings belong to your account.">
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink href="/login">Sign in</ButtonLink>
            <ButtonLink look="second" href="/signup">
              Create an account
            </ButtonLink>
          </div>
        </EmptyState>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-10 xl:grid-cols-[repeat(2,minmax(0,1fr))]">
        {user && (
          // Another account starts over
          <div key={user.id} className="contents">
            <Account user={user} />
            <TmdbKey user={user} />
            <LibraryFile />
            <NewCodes />
            <DeleteAccount />
          </div>
        )}
        <About />
      </div>
    </Page>
  );
}
