"use client";

import { use } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { TitleBar } from "@/components/layout/title-bar";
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
    <div className="flex flex-col gap-4">
      <TitleBar />
      {KINDS.includes(type) && /^[1-9]\d*$/.test(id) ? (
        <ForAccount tmdbId={Number(id)} mediaType={type as MediaType} />
      ) : (
        <EmptyState icon="search" title="There is no such title" text="The address may be cut off. The search finds it.">
          <ButtonLink href="/search">Search</ButtonLink>
        </EmptyState>
      )}
    </div>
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
    return (
      <EmptyState icon="lists" title="Sign in to open titles" text="Your lists and your marks need an account.">
        <ButtonLink href="/login">Sign in</ButtonLink>
      </EmptyState>
    );
  }
  if (!user.hasTmdbKey) {
    return (
      <EmptyState icon="key" title="A free TMDB key is missing" text="Titles and posters come from TMDB, with your own key.">
        <ButtonLink href="/profile">Open Settings</ButtonLink>
      </EmptyState>
    );
  }
  return <Title {...title} />;
}

function Title({ tmdbId, mediaType }: TitleProps) {
  // Every button of the page sets a value through `change`: it shows at once and is saved after
  const { details, tracked, isLoading, problem, change, refresh } = useTitle(tmdbId, mediaType);

  if (isLoading) return <PageLoading />;
  if (!details) {
    return (
      <EmptyState icon="warning" title="This title can not be opened" text={problem ?? "Please try again."}>
        <Button look="second" onClick={() => void refresh()}>
          Try again
        </Button>
      </EmptyState>
    );
  }
  const Page = mediaType === "movie" ? MoviePage : SeriesPage;
  return <Page details={details} tracked={tracked} change={change} />;
}
