"use client";

import { Button } from "@/components/ui/button";
import { MovieCollection } from "./movie-collection";
import { AddButton, RemoveButton } from "./title-actions";
import { TitleHeader, type TitleParts } from "./title-header";
import { TitleSettings } from "./title-settings";

export function MoviePage({ details, tracked, change }: TitleParts) {
  const isWatched = tracked?.status === "watched";
  const collection = details.belongsToCollection;
  return (
    <div className="flex flex-col gap-8">
      <TitleHeader details={details}>
        <div className="flex gap-3 max-md:flex-col">
          {!tracked && <AddButton details={details} change={change} />}
          <Button
            look={tracked && !isWatched ? "main" : "second"}
            icon={isWatched ? undefined : "tick"}
            onClick={() => change({ type: "movie", watched: !isWatched })}
          >
            {isWatched ? "Mark as not watched" : "Mark as watched"}
          </Button>
        </div>
        {tracked && <RemoveButton details={details} change={change} />}
      </TitleHeader>

      {tracked && <TitleSettings tracked={tracked} change={change} />}
      {collection && <MovieCollection id={collection.id} name={collection.name} movieId={details.id} />}
    </div>
  );
}
