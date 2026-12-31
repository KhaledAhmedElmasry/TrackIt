"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextBox } from "@/components/ui/text-box";
import { ask } from "@/lib/client/ask";
import { useJob } from "@/lib/client/use-job";
import { useAuth } from "./auth-context";

interface TmdbKeyFormProps {
  onSaved?: () => Promise<unknown> | void;
  /** The button that leaves it as it is. */
  cancel?: { label: string; onPress: () => void };
}

/** Takes the viewer's own TMDB key, and says where to get one. */
export function TmdbKeyForm({ onSaved, cancel }: TmdbKeyFormProps) {
  const { refreshUser } = useAuth();
  const { isBusy, problem, setProblem, run } = useJob();
  const [key, setKey] = useState("");

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    if (!key.trim()) return setProblem("Paste your key first.");
    void run(async () => {
      const body = { keyType: "tmdb", key: key.trim() };
      const { problem } = await ask("/api/keys", { body, failed: "The key was not saved." });
      if (problem) return problem;
      setKey("");
      await Promise.all([refreshUser(), onSaved?.()]);
    });
  };

  return (
    <div className="w-full max-w-xl">
      <a
        href="https://www.themoviedb.org/settings/api"
        target="_blank"
        rel="noopener noreferrer"
        className="-mx-1 inline-flex min-h-11 items-center rounded-control px-1 font-bold underline underline-offset-4"
      >
        Get a key on TMDB
      </a>
      <form onSubmit={save} noValidate className="mt-3 flex flex-col gap-6">
        <TextBox
          label="TMDB key"
          type="password"
          autoComplete="off"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          problem={problem}
        />
        <div className="flex flex-wrap justify-end gap-3">
          {cancel && (
            <Button look="second" onClick={cancel.onPress}>
              {cancel.label}
            </Button>
          )}
          <Button type="submit" isBusy={isBusy}>
            Save key
          </Button>
        </div>
      </form>
    </div>
  );
}
