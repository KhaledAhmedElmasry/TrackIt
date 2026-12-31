"use client";

import { useRef, useState } from "react";
import { useAuth, type UserProfile } from "@/components/auth/auth-context";
import { TmdbKeyForm } from "@/components/auth/tmdb-key-form";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { ask } from "@/lib/client/ask";
import { useCachedFetch } from "@/lib/client/cache";
import { useJob } from "@/lib/client/use-job";
import { Row, Words } from "./part";

/** The viewer's own key for TMDB. It is never shown, only its last four characters. */
export function TmdbKey({ user }: { user: UserProfile }) {
  const { refreshUser } = useAuth();
  const { data, refresh } = useCachedFetch<{ tmdb: { lastFour?: string } }>("/api/keys", user.id);
  const { isBusy, problem, setProblem, run } = useJob();
  const [step, setStep] = useState<"replace" | "remove" | null>(null);
  const steps = useRef<HTMLElement>(null);
  const lastFour = data?.tmdb.lastFour;

  const goTo = (next: typeof step) => {
    setStep(next);
    setProblem(null);
    // Each step takes away what was pressed, so the keyboard goes on from here
    steps.current?.focus();
  };
  const remove = () =>
    run(async () => {
      const { problem } = await ask("/api/keys", {
        method: "DELETE",
        body: { keyType: "tmdb" },
        failed: "The key was not removed.",
      });
      if (problem) return problem;
      await Promise.all([refreshUser(), refresh()]);
      goTo(null);
    });

  return (
    <Row
      ref={steps}
      title="Your TMDB key"
      text={
        user.hasTmdbKey
          ? `Your key is saved${lastFour ? `, and ends with ${lastFour}` : ""}.`
          : "Titles and posters come from TMDB with your own key. It is free, and it is saved encrypted."
      }
      action={
        user.hasTmdbKey &&
        step === null && (
          <>
            <Button look="plain" onClick={() => goTo("remove")}>
              <Words short="Remove">Remove key</Words>
            </Button>
            <Button look="second" onClick={() => goTo("replace")}>
              <Words short="Change">Change key</Words>
            </Button>
          </>
        )
      }
    >
      {!user.hasTmdbKey && <TmdbKeyForm onSaved={refresh} />}
      {user.hasTmdbKey && step === "replace" && (
        <TmdbKeyForm
          onSaved={async () => {
            await refresh();
            goTo(null);
          }}
          cancel={{ label: "Keep the old key", onPress: () => goTo(null) }}
        />
      )}
      {user.hasTmdbKey && step === "remove" && (
        <>
          <p className="max-w-2xl">
            Without the key, nothing new can be found or opened. Your lists and marks stay. Do you want to remove it?
          </p>
          {problem && (
            <Notice icon="warning" isProblem>
              {problem}
            </Notice>
          )}
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => goTo(null)}>Keep it</Button>
            <Button look="danger" isBusy={isBusy} onClick={remove}>
              Yes, remove it
            </Button>
          </div>
        </>
      )}
    </Row>
  );
}
