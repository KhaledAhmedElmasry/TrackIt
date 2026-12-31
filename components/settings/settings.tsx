"use client";

import { useAuth } from "@/components/auth/auth-context";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Page, PageLoading } from "@/components/ui/page";
import { About } from "./about";
import { Account } from "./account";
import { Box, Card } from "./card";
import { DeleteAccount } from "./delete-account";
import { LibraryFile } from "./library-file";
import { TmdbKey } from "./tmdb-key";

export function Settings() {
  const { user, isLoading } = useAuth();

  return (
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
      {/* Two columns in a wide window. On a phone they are one, with the end of the account last */}
      <div className="flex flex-col gap-7 md:gap-[34px] xl:grid xl:grid-cols-2 xl:items-start xl:gap-x-[30px]">
        {user && (
          // Another account starts over
          <div key={user.id} className="contents">
            <Account user={user} />
            <Card title="Your library">
              <TmdbKey user={user} />
              <LibraryFile />
            </Card>
          </div>
        )}
        <About />
        {user && (
          <Box>
            <DeleteAccount key={user.id} />
          </Box>
        )}
      </div>
    </Page>
  );
}
