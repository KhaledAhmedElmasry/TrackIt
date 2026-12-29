"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextBox } from "@/components/ui/text-box";

const PROBLEM = "Type a number from 0 to 10, with at most two decimals, such as 7.5.";

/** Reads "8.25" and "8,25". Null when it is no rating. */
function readRating(typed: string): number | null {
  const text = typed.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{0,2})?$/.test(text)) return null;
  return Number(text) <= 10 ? Number(text) : null;
}

interface RatingDialogProps {
  rating: number | null;
  onSave: (rating: number | null) => void;
  onClose: () => void;
}

export function RatingDialog({ rating, onSave, onClose }: RatingDialogProps) {
  const [typed, setTyped] = useState(rating === null ? "" : String(rating));
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <Dialog title="My rating" onClose={onClose}>
      <form
        className="mt-5 flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          const next = readRating(typed);
          if (next === null) setProblem(PROBLEM);
          else onSave(next);
        }}
      >
        <TextBox
          label="From 0 to 10"
          inputMode="decimal"
          autoComplete="off"
          value={typed}
          problem={problem}
          onChange={(event) => {
            setTyped(event.target.value);
            setProblem(null);
          }}
        />
        <div className="flex flex-wrap gap-3">
          <Button type="submit">Save</Button>
          <Button look="second" onClick={onClose}>
            Cancel
          </Button>
          {rating !== null && (
            <Button look="quiet" onClick={() => onSave(null)}>
              Clear my rating
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
