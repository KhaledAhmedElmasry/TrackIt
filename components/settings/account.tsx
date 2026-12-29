"use client";

import { type FormEvent, useState } from "react";
import { useAuth, type UserProfile } from "@/components/auth/auth-context";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextBox } from "@/components/ui/text-box";
import { ask } from "@/lib/client/ask";
import { useJob } from "@/lib/client/use-job";
import { Card } from "./card";

/** Who is signed in. */
export function Account({ user }: { user: UserProfile }) {
  const { logout } = useAuth();
  const { isBusy, run } = useJob();

  return (
    <Card title="Account">
      <div className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="font-bold wrap-anywhere">{user.email}</p>
          {/* The notice at the top of the page can send the email again */}
          <p className="mt-1 flex items-center gap-2 text-[15px]">
            <span className={user.isVerified ? "text-main" : "text-warning"}>
              <Icon name={user.isVerified ? "tick" : "warning"} size={18} />
            </span>
            {user.isVerified ? "Confirmed" : "Not confirmed yet"}
          </p>
        </div>
        <Button look="second" isBusy={isBusy} onClick={() => run(logout)}>
          Sign out
        </Button>
      </div>
      <NameForm current={user.username ?? ""} />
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
    <form onSubmit={save} noValidate className="flex w-full max-w-xl flex-col items-start gap-4 border-line border-t pt-5">
      <div className="w-full">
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
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" look="second" isBusy={isBusy} disabled={isSame}>
          Save name
        </Button>
        <p role="status" className="text-[15px]">
          {isSaved && "Your name is saved."}
        </p>
      </div>
    </form>
  );
}
