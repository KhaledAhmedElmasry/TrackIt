"use client";

import { type ReactNode, use } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { BackButton } from "@/components/layout/back-button";
import { KeyFirst, SignInFirst } from "@/components/auth/first-steps";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, PageLoading } from "@/components/ui/page";
import { useTitle } from "@/lib/client/use-titles";
import type { MediaType } from "@/lib/models/types";
import { MoviePage } from "./movie-page";
import { SeriesPage } from "./series-page";

interface TitlePageProps {
  params: Promise<{ type: string; id: string }>;
}

const KINDS: readonly string[] = ["movie", "tv"] satisfies MediaType[];

/** The page of one movie or series: what it is, how far the viewer is, and everything to do with it. */
export function TitlePage({ params }: TitlePageProps) {
  const { type, id } = use(params);
  return (
    <>
      {KINDS.includes(type) && /^[1-9]\d*$/.test(id) ? (
        <ForAccount tmdbId={Number(id)} mediaType={type as MediaType} />
      ) : (
        <Instead><EmptyState title="There is no such title" text="The address may be cut off. The search finds it.">
          <ButtonLink href="/search">Search</ButtonLink>
        </EmptyState></Instead>
      )}
    </>
  );
}

/** In place of the title, with the way back above it on a phone. */
function Instead({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="mb-5 pt-safe md:hidden">
        <div className="pt-4">
          <BackButton />
        </div>
      </div>
      {children}
    </>
  );
}

interface TitleProps {
  tmdbId: number;
  mediaType: MediaType;
}

function ForAccount(title: TitleProps) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <PageLoading />;
  if (!user) {
    return <Instead><SignInFirst title="Sign in to open titles" text="Your lists and your marks need an account." /></Instead>;
  }
  if (!user.hasTmdbKey) return <Instead><KeyFirst /></Instead>;
  return <Title {...title} />;
}

function Title({ tmdbId, mediaType }: TitleProps) {
  // Every button of the page sets a value through `change`: it shows at once and is saved after
  const { details, tracked, isLoading, problem, change, refresh } = useTitle(tmdbId, mediaType);

  if (isLoading) return <PageLoading />;
  if (!details) {
    return (
      <Instead><EmptyState title="This title can't be opened" text={problem ?? "Please try again."}>
        <Button look="second" onClick={() => void refresh()}>
          Try again
        </Button>
      </EmptyState></Instead>
    );
  }
  const Page = mediaType === "movie" ? MoviePage : SeriesPage;
  return <Page details={details} tracked={tracked} change={change} />;
}
