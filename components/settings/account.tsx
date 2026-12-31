"use client";

import { type FormEvent, useState } from "react";
import { useAuth, type UserProfile } from "@/components/auth/auth-context";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextBox } from "@/components/ui/text-box";
import { ask } from "@/lib/client/ask";
import { useJob } from "@/lib/client/use-job";
import { Card, Row } from "./card";
import { NewCodes } from "./new-codes";

/** Who is signed in. */
export function Account({ user }: { user: UserProfile }) {
  const { logout } = useAuth();
  const { isBusy, run } = useJob();

  return (
    <Card title="Account">
      <Row
        title={user.email}
        // The notice at the top of the page can send the email again
        text={
          <span className="flex items-center gap-2">
            <span className={user.isVerified ? "text-text" : "text-warning"}>
              <Icon name={user.isVerified ? "tick" : "warning"} size={16} />
            </span>
            {user.isVerified ? "Confirmed" : "Not confirmed yet"}
          </span>
        }
        actions={
          <Button look="second" isBusy={isBusy} onClick={() => run(logout)}>
            Sign out
          </Button>
        }
      />
      <NameForm current={user.username ?? ""} />
      <NewCodes />
    </Card>
  );
}

function NameForm({ current }: { current: string }) {
  const { refreshUser } = useAuth();
  const { isBusy, problem, run } = useJob();
  const [typed, setTyped] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const name = typed ?? current;
  const isSame = !name.trim() || name.trim() === current;

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (isSame || isBusy) return;
    void run(async () => {
      const { problem } = await ask("/api/user/username", { body: { username: name.trim() }, failed: "The name was not saved." });
      if (problem) return problem;
      await refreshUser();
      setTyped(null);
      setIsSaved(true);
    });
  };

  return (
    <form onSubmit={save} noValidate className="py-4">
      <div className="flex max-w-xl items-start gap-3">
        <div className="min-w-0 flex-1">
          <TextBox
            label="Name"
            autoComplete="nickname"
            maxLength={30}
            value={name}
            onChange={(event) => {
              setTyped(event.target.value);
              setIsSaved(false);
            }}
            problem={problem}
          />
        </div>
        {/* On the line of the box, under its name */}
        <span className="mt-[29px]">
          <Button type="submit" look="second" isBusy={isBusy} disabled={isSame}>
            Save name
          </Button>
        </span>
      </div>
      <p role="status" className="mt-3 empty:hidden">
        {isSaved && "Your name is saved."}
      </p>
    </form>
  );
}
