"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextBox } from "@/components/ui/text-box";
import { apiErrorMessage } from "@/lib/client/api-error";
import { BRAND } from "@/lib/brand";
import { useAuth } from "./auth-context";

const KEY_PAGE = "https://www.themoviedb.org/settings/api";

/** Asks a new viewer for their own TMDB key, because nothing can be found without it. */
export function FirstRunDialog() {
  const { user, refreshUser } = useAuth();
  const [isSkipped, setIsSkipped] = useState(false);
  const [key, setKey] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!user || user.hasTmdbKey || isSkipped) return null;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!key.trim()) return setProblem("Paste your key first.");

    setIsSaving(true);
    setProblem(null);
    try {
      const response = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyType: "tmdb", key: key.trim() }),
      });
      if (response.ok) await refreshUser();
      else setProblem(apiErrorMessage(await response.json().catch(() => null), "The key was not saved. Please try again."));
    } catch {
      setProblem("The key was not saved. Check your connection.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog title="Add your free TMDB key" onClose={() => setIsSkipped(true)}>
      <p className="mt-3">
        {BRAND.name} gets its titles and posters from TMDB with your own key. The key is free, and it is saved encrypted.
      </p>
      <a
        href={KEY_PAGE}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 inline-flex min-h-11 items-center font-bold text-main hover:text-text"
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
          <Button look="second" onClick={() => setIsSkipped(true)}>
            Not now
          </Button>
          <Button type="submit" isBusy={isSaving}>
            Save key
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
