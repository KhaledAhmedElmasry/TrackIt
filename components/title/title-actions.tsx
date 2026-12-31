"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LIST_NAMES } from "@/lib/utils/title-text";
import type { TitleParts } from "./title-header";

/** For a title that is on no list yet. */
export function AddButton({ details, change }: Omit<TitleParts, "tracked">) {
  const { title, posterPath, yearRange, mediaType } = details;
  return (
    <Button
      icon="plus"
      isOnPicture
      onClick={() => change({ type: "add", info: { title, posterPath, yearRange }, notify: mediaType === "tv" })}
    >
      Add to {LIST_NAMES.want_to_watch}
    </Button>
  );
}

/** Asks first, because the marks and the rating go too. */
export function RemoveButton({ details, change }: Omit<TitleParts, "tracked">) {
  const [isAsking, setIsAsking] = useState(false);
  const close = () => setIsAsking(false);
  return (
    <>
      <div className="order-4 flex justify-center md:basis-full md:justify-start">
        <Button look="quiet" onClick={() => setIsAsking(true)}>
          Remove from my lists
        </Button>
      </div>
      {isAsking && (
        <Dialog title={`Remove “${details.title}”?`} onClose={close}>
          <p className="mt-3">Your marks and your rating for it are deleted too.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              look="danger"
              onClick={() => {
                close();
                change({ type: "remove" });
              }}
            >
              Remove
            </Button>
            <Button look="second" onClick={close}>
              Cancel
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
