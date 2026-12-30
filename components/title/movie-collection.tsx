"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { WatchedMark } from "@/components/ui/marks";
import { Notice } from "@/components/ui/notice";
import { PageLoading, Section } from "@/components/ui/page";
import { PosterCard, PosterGrid } from "@/components/ui/poster-card";
import { useCachedFetch } from "@/lib/client/cache";
import { useLibrary } from "@/lib/client/use-titles";
import { yearsText } from "@/lib/utils/title-text";

interface Part {
  id: number;
  title: string;
  posterPath: string | null;
  yearRange: string;
}

const NAMES_AT_MOST = 6;

function namesText(parts: Part[]): string {
  const names = parts.map(({ title }) => title);
  if (names.length > NAMES_AT_MOST) {
    const others = names.length - NAMES_AT_MOST + 1;
    names.splice(NAMES_AT_MOST - 1, others, `${others} others`);
  }
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

interface MovieCollectionProps {
  id: number;
  name: string;
  /** The movie whose page this is. */
  movieId: number;
}

/** The movies of its set. Each can be marked here, or all of them together. */
export function MovieCollection({ id, name, movieId }: MovieCollectionProps) {
  const { user } = useAuth();
  const { data, problem, refresh } = useCachedFetch<{ parts: Part[] }>(`/api/tmdb/collection?id=${id}`, user?.id);
  // The lists know every mark at once, also one that is still being saved
  const { library, setWatched } = useLibrary();
  const [isAsking, setIsAsking] = useState(false);

  const parts = data?.parts ?? [];
  const seen = new Set(
    library?.items.filter((item) => item.mediaType === "movie" && item.status === "watched").map((item) => item.tmdbId)
  );
  const missing = parts.filter((part) => !seen.has(part.id));
  const mark = ({ id: tmdbId, title, posterPath, yearRange }: Part, watched: boolean) =>
    setWatched(tmdbId, { title, posterPath, yearRange }, watched);
  const close = () => setIsAsking(false);

  return (
    <Section
      title={name}
      actions={
        data &&
        library && (
          <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-3 max-md:w-full max-md:justify-between">
            <span className="text-[15px] text-info">
              {parts.length - missing.length} of {parts.length} watched
            </span>
            {missing.length > 0 && (
              <Button look="second" onClick={() => setIsAsking(true)}>
                Mark all as watched
              </Button>
            )}
          </div>
        )
      }
    >
      {data ? (
        <PosterGrid>
          {parts.map((part) => (
            <PosterCard
              key={part.id}
              tmdbId={part.id}
              mediaType="movie"
              title={part.title}
              posterPath={part.posterPath}
              detail={yearsText(part.yearRange) || "No date yet"}
              note={part.id === movieId ? "This movie" : undefined}
            >
              <span className="absolute top-1.5 right-1.5 glass-thick rounded-full">
                <WatchedMark
                  isWatched={seen.has(part.id)}
                  name={part.title}
                  isBusy={!library}
                  onPress={() => mark(part, !seen.has(part.id))}
                />
              </span>
            </PosterCard>
          ))}
        </PosterGrid>
      ) : problem ? (
        <Notice
          isProblem
          title="This collection can not be shown"
          action={
            <Button look="second" onClick={() => void refresh()}>
              Try again
            </Button>
          }
        >
          {problem}
        </Notice>
      ) : (
        <PageLoading />
      )}

      {isAsking && (
        <Dialog title="Mark all as watched?" onClose={close}>
          <p className="mt-3">
            This marks {missing.length} more {missing.length === 1 ? "movie" : "movies"}: {namesText(missing)}.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              icon="tick"
              onClick={() => {
                close();
                for (const part of missing) mark(part, true);
              }}
            >
              Mark them
            </Button>
            <Button look="second" onClick={close}>
              Cancel
            </Button>
          </div>
        </Dialog>
      )}
    </Section>
  );
}
