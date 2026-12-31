"use client";

import { type FormEvent, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { Button } from "@/components/ui/button";
import { TextBox } from "@/components/ui/text-box";
import { ask } from "@/lib/client/ask";
import { useJob } from "@/lib/client/use-job";
import { Row, Words } from "./part";

/** What the viewer is called here. */
export function ViewerName({ current }: { current: string }) {
  const { refreshUser } = useAuth();
  const { isBusy, problem, setProblem, run } = useJob();
  /** What is in the box, while it is open. */
  const [typed, setTyped] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const row = useRef<HTMLElement>(null);
  const name = typed?.trim() ?? "";
  const isSame = !name || name === current;

  const change = () => {
    setTyped(current);
    setIsSaved(false);
  };
  const close = () => {
    setTyped(null);
    setProblem(null);
    // What was pressed goes away, so the keyboard goes on from here
    row.current?.focus();
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (isSame || isBusy) return;
    void run(async () => {
      const { problem } = await ask("/api/user/username", {
        body: { username: name },
        failed: "The name was not saved.",
      });
      if (problem) return problem;
      await refreshUser();
      setIsSaved(true);
      close();
    });
  };

  return (
    <Row
      ref={row}
      title="Name"
      text={typed === null && (current || "You have not set one.")}
      action={
        typed === null && (
          <Button look="second" onClick={change}>
            <Words short="Change">Change name</Words>
          </Button>
        )
      }
    >
      {typed !== null && (
        <form onSubmit={save} noValidate className="flex w-full max-w-xl flex-col gap-6">
          <TextBox
            label="Your name"
            autoComplete="nickname"
            maxLength={30}
            autoFocus
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            problem={problem}
          />
          <div className="flex flex-wrap justify-end gap-3">
            <Button look="second" disabled={isBusy} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" isBusy={isBusy} disabled={isSame}>
              Save name
            </Button>
          </div>
        </form>
      )}
      <p role="status" className="text-sm empty:hidden">
        {isSaved && "Your name is saved."}
      </p>
    </Row>
  );
}
