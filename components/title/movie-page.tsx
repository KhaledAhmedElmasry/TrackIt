"use client";

import { Button } from "@/components/ui/button";
import { MovieCollection } from "./movie-collection";
import { AddButton, RemoveButton } from "./title-actions";
import { TitleHeader, TitleLayout, type TitleParts } from "./title-header";
import { TitleSettings } from "./title-settings";

export function MoviePage({ details, tracked, change }: TitleParts) {
  const isWatched = tracked?.status === "watched";
  const collection = details.belongsToCollection;
  return (
    <TitleLayout>
      <TitleHeader details={details}>
        {!tracked && <AddButton details={details} change={change} />}
        <Button
          look={tracked && !isWatched ? "main" : "glass"}
          isOnPicture
          icon={isWatched ? undefined : "tick"}
          onClick={() => change({ type: "movie", watched: !isWatched })}
        >
          {isWatched ? "Mark as not watched" : "Mark as watched"}
        </Button>
      </TitleHeader>

      {tracked && <TitleSettings tracked={tracked} change={change} />}
      {collection && (
        <div className="min-w-0 max-md:order-1 md:order-2 md:basis-full">
          <MovieCollection id={collection.id} name={collection.name} movieId={details.id} />
        </div>
      )}
      {tracked && <RemoveButton details={details} change={change} />}
    </TitleLayout>
  );
}
